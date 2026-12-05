



import { describe, it, expect, beforeEach, vi } from "vitest";
import { InteractivityController } from "./interactivity";

describe("InteractivityController", () => {
  let c: InteractivityController;
  beforeEach(() => {
    c = new InteractivityController();
    document.body.innerHTML = "";
  });

  it("locks a field by setting inert + aria-disabled + data-vk-locked", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    c.lock(input, 250);
    expect(input.hasAttribute("inert")).toBe(true);
    expect(input.getAttribute("aria-disabled")).toBe("true");
    expect(input.getAttribute("data-vk-locked")).toBe("1");
  });

  it("isLocked returns true while locked", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    c.lock(input, 1000);
    expect(c.isLocked(input)).toBe(true);
    vi.advanceTimersByTime(500);
    expect(c.isLocked(input)).toBe(true);
    vi.useRealTimers();
  });

  it("unlocks after the duration elapses", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    c.lock(input, 500);
    expect(c.isLocked(input)).toBe(true);
    vi.advanceTimersByTime(600);
    expect(c.isLocked(input)).toBe(false);
    expect(input.hasAttribute("inert")).toBe(false);
    vi.useRealTimers();
  });

  it("unlock removes all attributes immediately", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    c.lock(input, 5000);
    c.unlock(input);
    expect(input.hasAttribute("inert")).toBe(false);
    expect(input.hasAttribute("aria-disabled")).toBe(false);
    expect(input.hasAttribute("data-vk-locked")).toBe(false);
  });

  it("extends the lock duration when locked again", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    c.lock(input, 100);
    vi.advanceTimersByTime(50);
    c.lock(input, 500);
    vi.advanceTimersByTime(200);

    expect(c.isLocked(input)).toBe(true);
    vi.advanceTimersByTime(400);

    expect(c.isLocked(input)).toBe(false);
    vi.useRealTimers();
  });

  it("withLock unlocks even if body throws", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    await expect(
      c.withLock(input, () => {
        throw new Error("boom");
      }, 1000)
    ).rejects.toThrow("boom");
    expect(c.isLocked(input)).toBe(false);
  });

  it("withLock runs body and returns its value", async () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    const result = await c.withLock(input, () => 42, 1000);
    expect(result).toBe(42);
    expect(c.isLocked(input)).toBe(false);
  });

  it("lockAll / unlockAll apply to all fields", () => {
    const a = document.createElement("input");
    const b = document.createElement("input");
    document.body.appendChild(a);
    document.body.appendChild(b);
    c.lockAll([a, b], 1000);
    expect(c.isLocked(a)).toBe(true);
    expect(c.isLocked(b)).toBe(true);
    c.unlockAll([a, b]);
    expect(c.isLocked(a)).toBe(false);
    expect(c.isLocked(b)).toBe(false);
  });

  it("lock caps duration at MAX_LOCK_MS (5s)", () => {
    vi.useFakeTimers();
    const input = document.createElement("input");
    document.body.appendChild(input);
    c.lock(input, 10000);
    vi.advanceTimersByTime(4500);

    expect(c.isLocked(input)).toBe(true);
    vi.advanceTimersByTime(1000);

    expect(c.isLocked(input)).toBe(false);
    vi.useRealTimers();
  });
});