# VaultKeepR iOS — Contexts & Hooks

## Overview

The iOS app uses React Context for global state management. Each provider encapsulates a specific domain (vault, wallet, premium, etc.) and exposes state + actions to child components via `useContext`.

---

## Contexts

### VaultContext (`context/VaultContext.tsx`)

The central context — manages the encrypted vault lifecycle.

```typescript
interface VaultContextValue {
  // State
  vault: Vault | null;
  viewState: string;            // Legacy navigation state
  isUnlocked: boolean;
  isLoading: boolean;
  error: string | null;

  // Actions
  createVault: (password: string) => Promise<void>;
  unlockVault: (password: string) => Promise<void>;
  unlockWithBiometric: () => Promise<void>;
  lockVault: () => void;
  saveVault: () => Promise<void>;
  addEntry: (entry: VaultEntry) => void;
  updateEntry: (id: string, patch: Partial<VaultEntry>) => void;
  deleteEntry: (id: string) => void;

  // Biometric
  isBiometricEnabled: boolean;
  enrollBiometric: (password: string) => Promise<void>;

  // Delegation
  getAutosaveDelegation: () => Promise<AutosaveDelegation | null>;
  signUnlockDelegation: () => Promise<void>;
}
```

**Key behaviors:**
- On unlock: loads encrypted payload from AsyncStorage, derives key via Argon2, decrypts
- On save: serializes vault, encrypts with cached key, writes to AsyncStorage
- On lock: clears cached key, sets `isUnlocked = false`
- Biometric unlock: reads key from Keychain, bypasses password entry

---

### WalletContext (`context/WalletContext.tsx`)

Manages the Ethereum wallet for IPFS authentication and smart account operations.

```typescript
interface WalletContextValue {
  address: string | null;
  isConnected: boolean;
  isPasskeyDerived: boolean;    // true if wallet derived from passkey PRF

  // Actions
  connectWallet: (mnemonic?: string) => Promise<void>;
  connectWithPasskey: () => Promise<void>;
  signMessage: (message: string) => Promise<string>;
  disconnect: () => void;
}
```

**Key behaviors:**
- Mnemonic-based: derives HD wallet from BIP-39 mnemonic
- Passkey-based: derives secp256k1 key from passkey PRF secret
- `signMessage` used for IPFS delegation signing and smart account operations

---

### PremiumContext (`context/PremiumContext.tsx`)

Manages in-app purchase state and feature gating.

```typescript
interface PremiumContextValue {
  isPremium: boolean;
  isLoading: boolean;
  products: Product[];
  purchase: (productId: string) => Promise<void>;
  restorePurchases: () => Promise<void>;
  checkPremium: () => Promise<boolean>;
}
```

Uses `expo-iap` for App Store in-app purchases.

---

### NfcContext (`context/NfcContext.tsx`)

Manages NFC passport reading state.

```typescript
interface NfcContextValue {
  isAvailable: boolean;
  isReading: boolean;
  passportData: PassportData | null;
  readPassport: () => Promise<PassportData>;
  clearPassport: () => void;
}
```

Uses `NFCPassportReader` pod for iOS NFC passport reading.

---

### AutosaveContext (`context/AutosaveContext.tsx`)

Manages IPFS autosave state and delegation.

```typescript
interface AutosaveContextValue {
  isAutosaveEnabled: boolean;
  lastSaveTimestamp: number | null;
  delegation: AutosaveDelegation | null;
  saveToIpfs: () => Promise<void>;
  refreshDelegation: () => Promise<void>;
}
```

---

### DemoContext (`context/DemoContext.tsx`)

Toggles demo mode with pre-populated vault entries for testing/screenshots.

---

### iapBridge (`context/iapBridge.ts`)

Bridge between `expo-iap` and the Premium context. Handles product listing, purchase flow, and receipt validation.

---

## Hooks

### useVaultGuard (`hooks/useVaultGuard.ts`)

Guards screen access based on vault lock state. Redirects to unlock screen if vault is locked.

```typescript
function useVaultGuard(): { isGuarded: boolean; vault: Vault | null }
```

---

### useAutoLock (`hooks/useAutoLock.ts`)

Automatically locks the vault after a configurable inactivity timeout.

```typescript
function useAutoLock(timeoutMs?: number): void
```

Listens to app state changes (`AppState.addEventListener`) and navigation events. Calls `lockVault()` when the timeout expires.

---

### useDeviceSecurity (`hooks/useDeviceSecurity.ts`)

Checks device security status (biometric hardware available, jailbreak detection).

```typescript
function useDeviceSecurity(): {
  hasBiometric: boolean;
  isJailbroken: boolean;
  biometricType: 'faceid' | 'touchid' | null;
}
```

---

### useAlias (`hooks/useAlias.ts`)

Manages email alias generation and management.

---

### usePwnedPasswordCheck (`hooks/usePwnedPasswordCheck.ts`)

Checks passwords against the HIBP breach database using k-anonymity (only first 5 chars of SHA-1 hash sent).

---

### useReduceMotion (`hooks/useReduceMotion.ts`)

Respects the system "Reduce Motion" accessibility setting for animations.

---

## Storage Modules

| Module | Store | Purpose |
|---|---|---|
| `vaultStorage.ts` | AsyncStorage + Keychain | Vault encrypt/decrypt, biometric key management |
| `secretKeyStorage.ts` | Keychain | Smart account secret key |
| `autofillStorage.ts` | AsyncStorage | AutoFill credentials cache |
| `cloudStorage.ts` | AsyncStorage | Cloud vault state |
| `documentStorage.ts` | AsyncStorage | Document vault metadata |
| `fragmentStorage.ts` | AsyncStorage | Shamir fragment storage |
| `syncStorage.ts` | AsyncStorage | Sync state and CID pointers |
