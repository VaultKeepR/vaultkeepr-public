import { secureWipe } from "@vaultkeepr/core";

export interface SessionKeyGuardOptions {
  autoLockMs: number;
  hiddenLockMs: number;
  /** Panic mode: lock as soon as the page becomes hidden, even with a normal pending hidden timer. */
  lockOnHiddenImmediately?: boolean;
}

export const DEFAULT_HIDDEN_LOCK_MS = 600_000;

const DEFAULTS: SessionKeyGuardOptions = { autoLockMs: 300_000, hiddenLockMs: DEFAULT_HIDDEN_LOCK_MS };

export interface SessionGuardSettings {
  autoLockMs: number;
  lockOnHidden: boolean;
  panicMode?: boolean;
}

export function sessionGuardOptionsFromSettings(settings: SessionGuardSettings): SessionKeyGuardOptions {
  return {
    autoLockMs: settings.autoLockMs,
    hiddenLockMs: settings.lockOnHidden ? DEFAULT_HIDDEN_LOCK_MS : 0,
    lockOnHiddenImmediately: Boolean(settings.panicMode && settings.lockOnHidden)
  };
}

export class SessionKeyGuard {
  private masterKey: Uint8Array | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private hiddenTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private opts: SessionKeyGuardOptions;

  constructor(options?: Partial<SessionKeyGuardOptions>) {
    this.opts = { ...DEFAULTS, ...options };
  }

  configure(options: Partial<SessionKeyGuardOptions>): void {
    const hadPendingHiddenLock = this.hiddenTimer !== null;
    this.opts = { ...this.opts, ...options };
    if (!this.masterKey) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.hiddenTimer) {
      clearTimeout(this.hiddenTimer);
      this.hiddenTimer = null;
    }
    this.registerActivity();
    if (hadPendingHiddenLock) {
      if (this.opts.lockOnHiddenImmediately) {
        this.lock();
      } else if (this.opts.hiddenLockMs > 0) {
        this.hiddenTimer = setTimeout(() => this.lock(), this.opts.hiddenLockMs);
      }
    }
  }

  setKey(key: Uint8Array): void {
    if (this.masterKey) secureWipe(this.masterKey);
    this.masterKey = key;
    this.registerActivity();
  }

  getKey(): Uint8Array | null {
    return this.masterKey;
  }

  isUnlocked(): boolean {
    return this.masterKey !== null;
  }

  lock(): void {
    this.clearTimers();
    if (this.masterKey) {
      secureWipe(this.masterKey);
      this.masterKey = null;
      this.listeners.forEach((cb) => cb());
    }
  }

  registerActivity(): void {
    if (!this.masterKey) return;
    if (this.timer) clearTimeout(this.timer);
    if (this.opts.autoLockMs > 0) this.timer = setTimeout(() => this.lock(), this.opts.autoLockMs);
  }

  markHidden(): void {
    if (!this.masterKey) return;
    if (this.opts.lockOnHiddenImmediately) {
      this.lock();
      return;
    }
    if (this.hiddenTimer) clearTimeout(this.hiddenTimer);
    if (this.opts.hiddenLockMs > 0) this.hiddenTimer = setTimeout(() => this.lock(), this.opts.hiddenLockMs);
  }

  markVisible(): void {
    if (this.hiddenTimer) {
      clearTimeout(this.hiddenTimer);
      this.hiddenTimer = null;
    }
  }

  onLock(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private clearTimers(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.hiddenTimer) clearTimeout(this.hiddenTimer);
    this.timer = null;
    this.hiddenTimer = null;
  }

  dispose(): void {
    this.clearTimers();
    this.listeners.clear();
    if (this.masterKey) secureWipe(this.masterKey);
    this.masterKey = null;
  }
}