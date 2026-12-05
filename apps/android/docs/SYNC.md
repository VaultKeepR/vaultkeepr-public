# VaultKeepR Android — IPFS Sync & Autosave

## Overview

The Android sync system is nearly identical to iOS. This document covers **Android-specific differences**. For the full sync architecture, see the iOS SYNC.md.

---

## Android-Specific Differences

### Delegation Storage

On Android, delegation tokens are stored in `delegationStorage.ts` using `react-native-keychain` (Android Keystore) with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` accessibility:

```typescript
// delegationStorage.ts
export interface UnlockDelegation {
  signature: string;
  deviceId: string;
  expiryTimestamp: number;
}

export interface AutosaveDelegation {
  signature: string;
  sessionId: string;
  expiryTimestamp: number;
  address: string;
}

export async function getStoredUnlockDelegation(address: string): Promise<UnlockDelegation | null>
export async function getStoredAutosaveDelegation(address: string): Promise<AutosaveDelegation | null>
```

The module includes migration from legacy AsyncStorage keys to Keychain.

### Keychain Differences

| Aspect | iOS | Android |
|---|---|---|
| Autosave delegation | Keychain (`react-native-keychain`) | Keychain (`delegationStorage.ts`) |
| Unlock delegation | Keychain (`react-native-keychain`) | Keychain (`delegationStorage.ts`) |
| Biometric key | Keychain with `BIOMETRY_CURRENT_SET` | Android Keystore |
| Access control | `WHEN_UNLOCKED_THIS_DEVICE_ONLY` | `WHEN_UNLOCKED_THIS_DEVICE_ONLY` |

### WASM Handling

Same as iOS — `ipfsSync.ts` checks `isWasmAvailable()` and falls back to JSON vault format when WASM is unavailable. On Android, Hermes also lacks WASM support, so the JSON fallback is the default path.

### Sync Mutex

Android does not use `syncMutex.ts` (iOS-only). Sync concurrency is handled differently — operations are serialized at the React context level rather than via a dedicated mutex.

---

## Module Breakdown

| Module | Purpose |
|---|---|
| `ipfsSync.ts` | Core sync logic (same as iOS) |
| `CidPoller.tsx` | Background CID polling (same as iOS) |
| `IpfsAutosave.tsx` | Background autosave (same as iOS) |
| `autosaveDelegation.ts` | API delegation (same as iOS) |
| `unlockDelegation.ts` | Unlock delegation (same as iOS) |
| `autosavePref.ts` | Autosave preference (same as iOS) |
| `cidPointer.ts` | CID pointer storage (same as iOS) |
| `vaultSignatureCache.ts` | Signature cache (same as iOS) |

---

## Storage Keys

Same as iOS, except delegation tokens use AsyncStorage instead of Keychain:

| Key Pattern | Store | Purpose |
|---|---|---|
| `vault-keeper-cid-{address}` | AsyncStorage | Current CID pointer |
| `vault-keeper-backup-{address}` | AsyncStorage | Backup CID |
| `vault-keeper-last-updated-{address}` | AsyncStorage | Last sync timestamp |
| `vault-keeper-payload` | AsyncStorage | Encrypted vault ciphertext |
| `vaultkeeper-autosave-delegation-{address}` | Keychain | Autosave delegation token |
| `vaultkeeper-unlock-delegation-{address}` | Keychain | Unlock delegation token |
| `vaultKeeperUnlockDelegationHours` | AsyncStorage | Delegation duration pref |
