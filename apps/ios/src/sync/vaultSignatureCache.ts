




let _cached: {address: string;signature: string;} | null = null;

export function setCachedVaultSignature(address: string, signature: string): void {
  _cached = { address: address.toLowerCase(), signature };
}

export function getCachedVaultSignature(address: string): string | null {
  if (!_cached || _cached.address !== address.toLowerCase()) return null;
  return _cached.signature;
}

export function clearCachedVaultSignature(): void {
  _cached = null;
}


let _manualSaveInProgress = false;

export function setManualSaveInProgress(inProgress: boolean): void {
  _manualSaveInProgress = inProgress;
}

export function isManualSaveInProgress(): boolean {
  return _manualSaveInProgress;
}