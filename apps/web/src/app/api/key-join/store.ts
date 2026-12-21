/**
 * Short-lived key-join blobs: a key sealed under a key derived from a 100-bit code (see @vaultkeepr/core).
 *
 * Memory only: nothing is written to disk, and a restart forgets every pending join.
 * Each blob is single-use and expires after JOIN_TTL_MS. The store holds no account, no address and no key in clear.
 */
import { JOIN_MAX_BLOB_BYTES } from "@/lib/keyJoinLimits";

export const JOIN_TTL_MS = 10 * 60 * 1000;
export const JOIN_MAX_ENTRIES = 500;
export { JOIN_MAX_BLOB_BYTES };

type JoinEntry = { blob: unknown; expiresAt: number };
const joins = new Map<string, JoinEntry>();

function sweep(now: number): void {
  for (const [id, entry] of joins) {
    if (entry.expiresAt <= now) joins.delete(id);
  }
}

export function putJoin(id: string, blob: unknown, now: number = Date.now()): "stored" | "exists" | "full" {
  sweep(now);
  if (joins.has(id)) return "exists";
  if (joins.size >= JOIN_MAX_ENTRIES) return "full";
  joins.set(id, { blob, expiresAt: now + JOIN_TTL_MS });
  return "stored";
}

/** Returns the blob once, then forgets it. Null when the ID is unknown, already used, or expired. */
export function takeJoin(id: string, now: number = Date.now()): unknown | null {
  sweep(now);
  const entry = joins.get(id);
  joins.delete(id);
  if (!entry || entry.expiresAt <= now) return null;
  return entry.blob;
}

export function joinCount(): number {
  return joins.size;
}
