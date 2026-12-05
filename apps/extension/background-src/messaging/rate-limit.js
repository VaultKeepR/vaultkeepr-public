















const RATE_LIMIT_ATTEMPTS_KEY = "vaultKeeperUnlockAttempts";

const RATE_LIMIT_LOCKOUT_KEY = "vaultKeeperUnlockLockout";
const BACKOFF_BASE = 1000;
const LOCKOUT_THRESHOLD = 10;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;






export async function checkUnlockRateLimit() {
  const now = Date.now();


  const local = await chrome.storage.local.get(RATE_LIMIT_LOCKOUT_KEY);
  const lockedUntil = local[RATE_LIMIT_LOCKOUT_KEY] || 0;


  if (lockedUntil > now) {
    const retryAfter = lockedUntil - now;
    return { blocked: true, reason: "too_many_attempts", retryAfterMs: retryAfter };
  }


  const r = await chrome.storage.session.get(RATE_LIMIT_ATTEMPTS_KEY);
  const data = r[RATE_LIMIT_ATTEMPTS_KEY] || { attempts: [] };


  data.attempts = data.attempts.filter((t) => now - t < 3600000);
  data.attempts.push(now);

  const count = data.attempts.length;


  if (count >= LOCKOUT_THRESHOLD) {
    await chrome.storage.local.set({ [RATE_LIMIT_LOCKOUT_KEY]: now + LOCKOUT_DURATION_MS });
    await chrome.storage.session.set({ [RATE_LIMIT_ATTEMPTS_KEY]: { attempts: [] } });
    return { blocked: true, reason: "too_many_attempts", retryAfterMs: LOCKOUT_DURATION_MS };
  }


  if (count > 1) {
    const lastAttempt = data.attempts[data.attempts.length - 2];
    const backoffMs = Math.min(BACKOFF_BASE * Math.pow(2, count - 2), 30000);
    if (now - lastAttempt < backoffMs) {
      const retryAfter = backoffMs - (now - lastAttempt);
      return { blocked: true, reason: "backoff", retryAfterMs: retryAfter };
    }
  }

  await chrome.storage.session.set({ [RATE_LIMIT_ATTEMPTS_KEY]: data });
  return { blocked: false };
}




export async function resetUnlockRateLimit() {
  await chrome.storage.session.remove(RATE_LIMIT_ATTEMPTS_KEY);
  await chrome.storage.local.remove(RATE_LIMIT_LOCKOUT_KEY);
}