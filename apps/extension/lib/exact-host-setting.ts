/**
 * Opt-in "exact host" credential matching setting.
 *
 * Stored in chrome.storage.local under EXACT_HOST_SETTING_KEY; absent or
 * false keeps the historical eTLD+1 policy. The module keeps a synchronous
 * cache so every existing synchronous matching call site (suggestions, badge,
 * picker, iframe fill relay) shares the same policy, refreshed at startup and
 * on storage changes. Exact-host matching is defense in depth: a sibling
 * subdomain sharing the registrable domain no longer receives suggestions or
 * fills when the user opts in.
 */
export const EXACT_HOST_SETTING_KEY = "vk_exact_host_match";

let exactHostMatchEnabled = false;
/**
 * Bumped on every applied change (direct setter or storage event). A load
 * captures this revision when it starts and ignores its result if a newer
 * change landed meanwhile: a slow startup read must not revert an opt-in.
 */
let settingRevision = 0;

export function setExactHostMatchEnabled(value: unknown): boolean {
  settingRevision += 1;
  exactHostMatchEnabled = value === true;
  return exactHostMatchEnabled;
}

export function isExactHostMatchEnabled(): boolean {
  return exactHostMatchEnabled;
}

/** Loads the stored setting into the cache; keeps the current value on error. */
export function loadExactHostMatchSetting(): Promise<boolean> {
  const startedAt = settingRevision;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: unknown) => {
      if (settled) return;
      settled = true;
      if (settingRevision !== startedAt) {
        // A storage event or explicit update landed after this read started:
        // the stale result must never overwrite the newer value.
        resolve(exactHostMatchEnabled);
        return;
      }
      resolve(setExactHostMatchEnabled(value));
    };
    try {
      if (
        typeof chrome === "undefined" ||
        !chrome.storage ||
        !chrome.storage.local ||
        typeof chrome.storage.local.get !== "function"
      ) {
        finish(undefined);
        return;
      }
      const get = chrome.storage.local.get as unknown as (
        key: string,
        cb: (result: Record<string, unknown>) => void
      ) => unknown;
      const maybe = get(EXACT_HOST_SETTING_KEY, (result) => {
        finish(result?.[EXACT_HOST_SETTING_KEY]);
      });
      // Some test doubles and MV3 promise-style callers return a Promise
      // instead of invoking the callback; accept both shapes.
      if (
        typeof maybe === "object" &&
        maybe !== null &&
        typeof (maybe as { then?: unknown }).then === "function"
      ) {
        (maybe as Promise<Record<string, unknown>>)
          .then((result) => finish(result?.[EXACT_HOST_SETTING_KEY]))
          .catch(() => finish(undefined));
      }
    } catch {
      finish(undefined);
    }
  });
}

function watchExactHostSetting(): void {
  try {
    if (
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.onChanged ||
      typeof chrome.storage.onChanged.addListener !== "function"
    ) {
      return;
    }
    chrome.storage.onChanged.addListener((changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== "local") return;
      const change = changes?.[EXACT_HOST_SETTING_KEY];
      if (change) setExactHostMatchEnabled(change.newValue);
    });
  } catch {
    // Storage events are unavailable in some lightweight test environments;
    // the synchronous default (off) still applies.
  }
}

watchExactHostSetting();
void loadExactHostMatchSetting();
