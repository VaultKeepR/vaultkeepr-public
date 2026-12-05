



















const orgVaultKeys = new Map<string, Uint8Array>();






export function setOrgVaultKey(vaultId: string, key: Uint8Array): void {

  const existing = orgVaultKeys.get(vaultId);
  if (existing) {
    existing.fill(0);
  }
  orgVaultKeys.set(vaultId, key);
}


export function getOrgVaultKey(vaultId: string): Uint8Array | undefined {
  const key = orgVaultKeys.get(vaultId);
  if (!key) return undefined;
  const copy = new Uint8Array(key.length);
  copy.set(key);
  return copy;
}

export function hasOrgVaultKey(vaultId: string): boolean {
  return orgVaultKeys.has(vaultId);
}


export function listOrgVaultIds(): string[] {
  return Array.from(orgVaultKeys.keys());
}






export function clearOrgKeys(): void {
  for (const key of orgVaultKeys.values()) {
    key.fill(0);
  }
  orgVaultKeys.clear();
}


export function orgKeyCount(): number {
  return orgVaultKeys.size;
}






export function lockAll(): void {
  clearOrgKeys();
}