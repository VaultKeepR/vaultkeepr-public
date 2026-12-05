/**
 * Write guard for the account pointer, shared by every background upload path (keyPassage.ts rule).
 *
 * - A device holding the account key writes normally.
 * - A key-less device writes only while the last read of its legacy pointer (this browser session,
 *   same account) says pass_to_key. pair_required, join_or_create and an unknown state are refused.
 *
 * passageWriteDecision is pure. checkPassageWrite reads the stored key and the cached state.
 * This module must not import vault-sync.js: vault-sync.js imports it.
 */
import { canWritePointer } from "@vaultkeepr/smart-account";
import { logger } from "@vaultkeepr/logger";
import { getStoredSecretKey, getPassageStateCache } from "./storage.js";

/** Error returned to callers when a write is refused. A code, not user text: callers must not show it raw. */
export const PASSAGE_READ_ONLY_ERROR = "passage-read-only";

export function passageWriteDecision({ hasSecretKey, address, cached }) {
  if (hasSecretKey) return { allowed: true, reason: "ready" };
  if (!cached || typeof cached.address !== "string" || typeof cached.kind !== "string") {
    return { allowed: false, reason: "state-unknown" };
  }
  if (typeof address !== "string" || address.trim().toLowerCase() !== cached.address.toLowerCase()) {
    return { allowed: false, reason: "other-account" };
  }
  if (cached.kind === "ready" || !canWritePointer({ kind: cached.kind })) {
    return { allowed: false, reason: cached.kind };
  }
  return { allowed: true, reason: "pass_to_key" };
}

/**
 * Decision for a pointer write under `address`. hasSecretKey is optional: when the caller already
 * knows it, it is not read again.
 */
export async function checkPassageWrite(address, hasSecretKey) {
  const keyed = typeof hasSecretKey === "boolean" ? hasSecretKey : !!(await getStoredSecretKey());
  const decision = passageWriteDecision({
    hasSecretKey: keyed,
    address,
    cached: keyed ? null : await getPassageStateCache()
  });
  if (!decision.allowed) logger.warn("[VK-bg] pointer write refused (key-less device):", decision.reason);
  return decision;
}
