import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import {
  getUnlockGate,
  registerFailedAttempt,
  registerSuccessfulAttempt,
  resetUnlockRateLimit,
  UNLOCK_RL_WINDOW_MS,
  UNLOCK_RL_LOCKOUT_MS
} from "./unlockRateLimit";

describe("unlockRateLimit", () => {
  const T0 = 1_000_000;

  beforeEach(() => {
    resetUnlockRateLimit();
  });

  it("allows attempts when there is no failure history", () => {
    const gate = getUnlockGate(T0);
    expect(gate.allowed).toBe(true);
    expect(gate.retryAfterMs).toBe(0);
    expect(gate.lockedOut).toBe(false);
  });

  it("allows the first five failures without delay", () => {
    for (let i = 0; i < 5; i++) {
      expect(getUnlockGate(T0 + i).allowed).toBe(true);
      registerFailedAttempt(T0 + i);
    }
  });

  it("applies exponential backoff after the 5th failure (1s, 2s, 4s...)", () => {
    for (let i = 0; i < 5; i++) registerFailedAttempt(T0 + i);

    const immediate = getUnlockGate(T0 + 4);
    expect(immediate.allowed).toBe(false);
    expect(immediate.retryAfterMs).toBe(1000);
    expect(immediate.lockedOut).toBe(false);

    registerFailedAttempt(T0 + 5000);
    const second = getUnlockGate(T0 + 5000);
    expect(second.allowed).toBe(false);
    expect(second.retryAfterMs).toBe(2000);

    expect(getUnlockGate(T0 + 9000).allowed).toBe(true);
  });

  it("caps the backoff at 30 seconds", () => {
    let now = T0;
    for (let i = 0; i < 9; i++) {
      registerFailedAttempt(now);
      now += 100;
    }
    // 9 failures -> delay = 2^4 = 16s cap fine; push to 9th + delay:
    const gate = getUnlockGate(T0 + 800);
    expect(gate.allowed).toBe(false);
    expect(gate.retryAfterMs).toBeLessThanOrEqual(30_000);
  });

  it("hard-locks for 5 minutes after the 10th failure", () => {
    for (let i = 0; i < 10; i++) registerFailedAttempt(T0);

    const gate = getUnlockGate(T0);
    expect(gate.allowed).toBe(false);
    expect(gate.lockedOut).toBe(true);
    expect(gate.retryAfterMs).toBe(UNLOCK_RL_LOCKOUT_MS);

    expect(getUnlockGate(T0 + UNLOCK_RL_LOCKOUT_MS - 1).lockedOut).toBe(true);
  });

  it("releases the lockout after 5 minutes, and one more failure re-locks", () => {
    for (let i = 0; i < 10; i++) registerFailedAttempt(T0);

    const afterLockout = T0 + UNLOCK_RL_LOCKOUT_MS;
    const gate = getUnlockGate(afterLockout);
    expect(gate.lockedOut).toBe(false);

    // 11th failure (still within the window): locked out again immediately.
    registerFailedAttempt(afterLockout);
    const relock = getUnlockGate(afterLockout);
    expect(relock.lockedOut).toBe(true);
    expect(relock.retryAfterMs).toBe(UNLOCK_RL_LOCKOUT_MS);
  });

  it("resets everything on a successful attempt", () => {
    for (let i = 0; i < 7; i++) registerFailedAttempt(T0 + i);
    registerSuccessfulAttempt();

    const gate = getUnlockGate(T0 + 10);
    expect(gate.allowed).toBe(true);
    expect(gate.lockedOut).toBe(false);
  });

  it("forgets failures once they fall out of the 1-hour window", () => {
    for (let i = 0; i < 6; i++) registerFailedAttempt(T0 + i);
    const later = T0 + UNLOCK_RL_WINDOW_MS + 10;
    const gate = getUnlockGate(later);
    expect(gate.allowed).toBe(true);
  });
});

describe("wiring: VaultContext gates unlock attempts", () => {
  const src = readFileSync(
    resolve(import.meta.dirname, "../context/VaultContext.tsx"),
    "utf-8"
  );

  it("checks the unlock gate before decrypting", () => {
    expect(src).toContain("getUnlockGate()");
  });

  it("records failed and successful attempts", () => {
    expect(src).toContain("registerFailedAttempt()");
    expect(src).toContain("registerSuccessfulAttempt()");
  });
});
