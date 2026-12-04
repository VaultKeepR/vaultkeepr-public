# VaultKeepR Android — Contexts & Hooks

## Overview

The Android contexts and hooks are identical to iOS. This document covers **Android-specific differences**. For the full context/hook documentation, see the iOS CONTEXTS.md.

---

## Android-Specific Differences

### VaultContext

Same as iOS. The `VaultProvider` manages vault state, create/unlock/lock/save, and biometric enrollment. The only difference is that biometric storage uses Android Keystore instead of iOS Keychain.

### WalletContext

Same as iOS. Ethereum wallet with mnemonic or passkey-derived keys.

### PremiumContext

Same as iOS. In-app purchases via `expo-iap` (Google Play Billing on Android).

### NfcContext

Same as iOS. NFC passport reading — uses platform-specific NFC APIs.

### AutosaveContext

Same as iOS. IPFS autosave state and delegation.

---

## Hooks

All hooks are identical to iOS:

| Hook | Purpose |
|---|---|
| `useVaultGuard` | Guards screen access based on vault lock state |
| `useAutoLock` | Auto-locks vault after inactivity timeout |
| `useDeviceSecurity` | Checks biometric hardware + root detection |
| `useAlias` | Email alias generation |
| `usePwnedPasswordCheck` | HIBP breach check (k-anonymity) |
| `useReduceMotion` | Respects system "Reduce Motion" setting |

---

## Storage Modules

| Module | Store | Android Difference |
|---|---|---|
| `vaultStorage.ts` | AsyncStorage + Keychain | Same as iOS |
| `secretKeyStorage.ts` | Keychain | Same as iOS |
| `autofillStorage.ts` | AsyncStorage | Same as iOS |
| `cloudStorage.ts` | AsyncStorage | Same as iOS |
| `documentStorage.ts` | AsyncStorage | Same as iOS |
| `fragmentStorage.ts` | AsyncStorage | Same as iOS |
| `syncStorage.ts` | AsyncStorage | Same as iOS |
| `delegationStorage.ts` | Keychain | **Android-only** — consolidated autosave + unlock delegation tokens (replaces separate `autosaveDelegation.ts` and `unlockDelegation.ts` on iOS) |

---

## Context Files

| File | Lines | Purpose |
|---|---|---|
| `VaultContext.tsx` | ~400 | Vault state + CRUD + biometric |
| `WalletContext.tsx` | ~200 | Ethereum wallet + signing |
| `PremiumContext.tsx` | ~100 | IAP state + feature gating |
| `NfcContext.tsx` | ~80 | NFC passport reading |
| `AutosaveContext.tsx` | ~100 | IPFS autosave state |
| `DemoContext.tsx` | ~60 | Demo mode toggle |
| `iapBridge.ts` | ~80 | expo-iap bridge |
