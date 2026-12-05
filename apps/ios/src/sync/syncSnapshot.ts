






















import type { Vault, VaultEntry, SecureDocument, CloudFile } from "@vaultkeepr/core";

const VOLATILE_FIELDS = new Set([
"useCount",
"lastUsedAt"]
);

function stripVolatileFields<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(obj)) {
    if (!VOLATILE_FIELDS.has(k)) out[k] = (obj as Record<string, unknown>)[k];
  }
  return out;
}

function byId<T extends {id: string;}>(a: T, b: T): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}







export function computeSyncSnapshot(vault: Vault): string {
  const entries: VaultEntry[] = vault.entries.
  map((e) => stripVolatileFields(e as unknown as Record<string, unknown>) as unknown as VaultEntry).
  sort(byId);
  const documents: SecureDocument[] = (vault.documents || []).
  map((d) => stripVolatileFields(d as unknown as Record<string, unknown>) as unknown as SecureDocument).
  sort(byId);
  const cloudFiles: CloudFile[] = (vault.cloudFiles || []).
  map((c) => stripVolatileFields(c as unknown as Record<string, unknown>) as unknown as CloudFile).
  sort(byId);
  return JSON.stringify({ e: entries, d: documents, c: cloudFiles });
}




export function __resetVolatileFieldsForTests(): void {

}