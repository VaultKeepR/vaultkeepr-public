import { logger } from "@vaultkeepr/logger";
export interface GenHistoryItem {
  password: string;
  createdAt: number;
}

export const GEN_HISTORY_KEY = "vk-gen-history";
export const GEN_HISTORY_MAX = 20;

export function pushHistory(
  prev: GenHistoryItem[],
  password: string,
  now: number,
  max: number = GEN_HISTORY_MAX
): GenHistoryItem[] {
  if (!password) return prev;
  if (prev.length > 0 && prev[0].password === password) return prev;
  return [{ password, createdAt: now }, ...prev].slice(0, max);
}

/**
 * History is intentionally MEMORY-ONLY: generated passwords are secrets and
 * must never be persisted. This only purges data written by older versions
 * that stored plaintext passwords in localStorage under `vk-gen-history`.
 */
export function clearGenHistory(): void {
  try {
    window.localStorage.removeItem(GEN_HISTORY_KEY);
  } catch (e) { logger.warn("[web] generator history clear failed:", (e as Error)?.message); }
}
