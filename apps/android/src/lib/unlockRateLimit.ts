// Failed-unlock rate limiter, mirroring the extension's unlock limiter
// (background-src/messaging/rate-limit.js): exponential backoff once 5 failed
// attempts are recorded within a 1-hour window, hard 5-minute lockout after
// 10 failures. State is in-memory for the app session (the extension uses
// chrome.storage.session, which is equally ephemeral).
//
// Usage: check getUnlockGate() before an unlock attempt, then call
// registerFailedAttempt() / registerSuccessfulAttempt() with the outcome.
//
// iOS mirror: apps/ios/src/lib/unlockRateLimit.ts (keep both in sync).

export const UNLOCK_RL_WINDOW_MS = 60 * 60 * 1000;
export const UNLOCK_RL_BACKOFF_START = 5;
export const UNLOCK_RL_LOCKOUT_AT = 10;
export const UNLOCK_RL_LOCKOUT_MS = 5 * 60 * 1000;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30 * 1000;

export interface UnlockGate {
  allowed: boolean;
  retryAfterMs: number;
  lockedOut: boolean;
}

let failures: number[] = [];
let lockedUntil = 0;

function prune(now: number): void {
  const cutoff = now - UNLOCK_RL_WINDOW_MS;
  failures = failures.filter((ts) => ts > cutoff);
}

export function getUnlockGate(now: number = Date.now()): UnlockGate {
  prune(now);
  if (lockedUntil > now) {
    return { allowed: false, retryAfterMs: lockedUntil - now, lockedOut: true };
  }
  if (failures.length >= UNLOCK_RL_BACKOFF_START) {
    const last = failures[failures.length - 1];
    const delay = Math.min(
      BASE_DELAY_MS * 2 ** (failures.length - UNLOCK_RL_BACKOFF_START),
      MAX_DELAY_MS
    );
    const readyAt = last + delay;
    if (readyAt > now) {
      return { allowed: false, retryAfterMs: readyAt - now, lockedOut: false };
    }
  }
  return { allowed: true, retryAfterMs: 0, lockedOut: false };
}

export function registerFailedAttempt(now: number = Date.now()): void {
  prune(now);
  failures.push(now);
  if (failures.length >= UNLOCK_RL_LOCKOUT_AT) {
    lockedUntil = now + UNLOCK_RL_LOCKOUT_MS;
  }
}

export function registerSuccessfulAttempt(): void {
  failures = [];
  lockedUntil = 0;
}

export function resetUnlockRateLimit(): void {
  failures = [];
  lockedUntil = 0;
}
