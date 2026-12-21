import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DEFAULT_HIDDEN_LOCK_MS, SessionKeyGuard, sessionGuardOptionsFromSettings } from "../session";

function key(n = 32): Uint8Array {
  return new Uint8Array(n).fill(1);
}

describe("SessionKeyGuard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("holds the key in memory and wipes it on lock", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 300_000, hiddenLockMs: 600_000 });
    guard.setKey(key());
    expect(guard.getKey()).not.toBeNull();
    guard.lock();
    expect(guard.getKey()).toBeNull();
    guard.dispose();
  });

  it("auto-locks after autoLockMs of inactivity", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 5_000, hiddenLockMs: 600_000 });
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(key());
    vi.advanceTimersByTime(4_999);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(guard.getKey()).toBeNull();
    expect(onLock).toHaveBeenCalledTimes(1);
    guard.dispose();
  });

  it("registerActivity postpones the auto-lock", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 5_000, hiddenLockMs: 600_000 });
    guard.setKey(key());
    vi.advanceTimersByTime(4_000);
    guard.registerActivity();
    vi.advanceTimersByTime(4_000);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(1_001);
    expect(guard.getKey()).toBeNull();
    guard.dispose();
  });

  it("locks after hiddenLockMs while hidden (simulated)", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 600_000, hiddenLockMs: 10_000 });
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(key());
    guard.markHidden();
    vi.advanceTimersByTime(9_999);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(2);
    expect(guard.getKey()).toBeNull();
    expect(onLock).toHaveBeenCalledTimes(1);
    guard.dispose();
  });

  it("markVisible cancels the pending hidden lock", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 600_000, hiddenLockMs: 10_000 });
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(key());
    guard.markHidden();
    guard.markVisible();
    vi.advanceTimersByTime(10_001);
    expect(guard.getKey()).not.toBeNull();
    expect(onLock).not.toHaveBeenCalled();
    guard.dispose();
  });

  it("locking twice does not double-fire the callback", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 1_000, hiddenLockMs: 600_000 });
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(key());
    guard.lock();
    guard.lock();
    expect(onLock).toHaveBeenCalledTimes(1);
    guard.dispose();
  });

  it("configure re-arms the pending auto-lock with the new timeout", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 300_000, hiddenLockMs: 600_000 });
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(key());
    vi.advanceTimersByTime(100_000);
    guard.configure({ autoLockMs: 60_000 });
    vi.advanceTimersByTime(59_999);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(guard.getKey()).toBeNull();
    expect(onLock).toHaveBeenCalledTimes(1);
    guard.dispose();
  });

  it("configure with autoLockMs 0 disables inactivity auto-lock", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 5_000, hiddenLockMs: 600_000 });
    guard.setKey(key());
    guard.configure({ autoLockMs: 0 });
    vi.advanceTimersByTime(10_000_000);
    expect(guard.getKey()).not.toBeNull();
    guard.dispose();
  });

  it("configure with hiddenLockMs 0 disables the hidden lock", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 600_000, hiddenLockMs: 10_000 });
    guard.setKey(key());
    guard.markHidden();
    guard.configure({ hiddenLockMs: 0 });
    vi.advanceTimersByTime(10_001);
    expect(guard.getKey()).not.toBeNull();
    guard.dispose();
  });

  it("configure with lockOnHidden false then true re-enables the hidden lock", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 600_000, hiddenLockMs: 0 });
    guard.setKey(key());
    guard.markHidden();
    vi.advanceTimersByTime(60_000);
    expect(guard.getKey()).not.toBeNull();
    guard.configure({ hiddenLockMs: 10_000 });
    guard.markHidden();
    vi.advanceTimersByTime(9_999);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(2);
    expect(guard.getKey()).toBeNull();
    guard.dispose();
  });

  it("panic mode makes lock-on-hidden immediate and stays locked on return", () => {
    const opts = sessionGuardOptionsFromSettings({ autoLockMs: 60_000, lockOnHidden: true, panicMode: true });
    expect(opts).toEqual({ autoLockMs: 60_000, hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS, lockOnHiddenImmediately: true });
    const guard = new SessionKeyGuard(opts);
    const onLock = vi.fn();
    guard.onLock(onLock);
    guard.setKey(key());
    guard.markHidden();
    expect(guard.getKey()).toBeNull();
    expect(onLock).toHaveBeenCalledTimes(1);
    guard.markVisible();
    expect(guard.getKey()).toBeNull();
    guard.dispose();
  });

  it("enabling panic mode while hidden locks immediately instead of waiting for the normal hidden timer", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 600_000, hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS });
    guard.setKey(key());
    guard.markHidden();
    guard.configure({ lockOnHiddenImmediately: true });
    expect(guard.getKey()).toBeNull();
    guard.dispose();
  });

  it("leaving panic mode restores normal auto-lock and hidden timers without a stale panic timer", () => {
    const guard = new SessionKeyGuard({ autoLockMs: 900_000, hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS });
    guard.setKey(key());
    guard.configure({ autoLockMs: 60_000, hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS, lockOnHiddenImmediately: true });
    vi.advanceTimersByTime(50_000);
    guard.configure({ autoLockMs: 900_000, hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS, lockOnHiddenImmediately: false });
    vi.advanceTimersByTime(60_000);
    expect(guard.getKey()).not.toBeNull();
    guard.markHidden();
    vi.advanceTimersByTime(DEFAULT_HIDDEN_LOCK_MS - 1);
    expect(guard.getKey()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(guard.getKey()).toBeNull();
    guard.dispose();
  });
});