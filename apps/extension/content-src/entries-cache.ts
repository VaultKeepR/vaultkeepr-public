
let _cachedEntries: any[] | null = null;
let _cachedLocked = false;
let _cacheTime = 0;
const ENTRIES_CACHE_TTL = 5000;
let _pendingEntriesCallbacks: ((entries: any[], locked: boolean) => void)[] | null = null;

function getCachedEntries(cb: (entries: any[], locked: boolean) => void) {
  if (typeof chrome === "undefined") {
    return;
  }
  const now = Date.now();
  if (_cachedEntries && now - _cacheTime < ENTRIES_CACHE_TTL) {
    cb(_cachedEntries, _cachedLocked);
    return;
  }
  if (!chrome.runtime?.id) {
    return;
  }
  // A second caller while a fetch is still in flight must not race it with
  // its own request: the slow response can arrive as lastError and would
  // open the picker with an empty vault (SPA re-open after navigation).
  if (_pendingEntriesCallbacks) {
    _pendingEntriesCallbacks.push(cb);
    return;
  }
  _pendingEntriesCallbacks = [cb];
  try {
    chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
      const waiters = _pendingEntriesCallbacks ?? [];
      _pendingEntriesCallbacks = null;
      if (chrome.runtime.lastError) {
        _cachedEntries = null;
        for (const waiter of waiters) waiter([], true);
        return;
      }
      const data =
      res && typeof res === "object" && "entries" in res ?
      res :
      { entries: Array.isArray(res) ? res : [], locked: false };
      _cachedEntries = Array.isArray(data.entries) ? data.entries : [];
      _cachedLocked = !!data.locked;
      _cacheTime = Date.now();
      for (const waiter of waiters) waiter(_cachedEntries ?? [], _cachedLocked);
    });
  } catch (err) {
    _pendingEntriesCallbacks = null;
  }
}















let _prefetchInFlight = false;
export function prefetchEntries(): void {
  if (typeof chrome === "undefined") return;
  const now = Date.now();
  if (_cachedEntries && now - _cacheTime < ENTRIES_CACHE_TTL) return;
  if (_prefetchInFlight) return;
  if (!chrome.runtime?.id) return;
  _prefetchInFlight = true;
  try {
    chrome.runtime.sendMessage(
      { type: "GET_VAULT_ENTRIES" },
      (res: unknown) => {
        _prefetchInFlight = false;
        if (chrome.runtime.lastError) {
          _cachedEntries = null;
          return;
        }
        const data =
        res && typeof res === "object" && "entries" in (res as Record<string, unknown>) ?
        res as {entries?: unknown;locked?: boolean;} :
        { entries: Array.isArray(res) ? res : [], locked: false };
        _cachedEntries = Array.isArray(data.entries) ? data.entries : [];
        _cachedLocked = !!data.locked;
        _cacheTime = Date.now();
      }
    );
  } catch (_err) {
    _prefetchInFlight = false;
  }
}

export function invalidateEntriesCache() {
  _cachedEntries = null;
  _cacheTime = 0;
  // Dropping the cache also drops its waiters: a response arriving for a
  // cancelled context must not open pickers with stale ownership.
  _pendingEntriesCallbacks = null;

  _prefetchInFlight = false;
}
export function prewarmEntriesCache(entries: any[], locked: boolean) {
  _cachedEntries = entries;
  _cachedLocked = locked;
  _cacheTime = Date.now();
}











export function getCachedEntriesSync(): {
  entries: any[];
  locked: boolean;
} | null {
  const now = Date.now();
  if (!_cachedEntries || now - _cacheTime >= ENTRIES_CACHE_TTL) {
    return null;
  }
  return { entries: _cachedEntries, locked: _cachedLocked };
}

export { getCachedEntries };