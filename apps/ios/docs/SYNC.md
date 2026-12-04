# VaultKeepR iOS — IPFS Sync & Autosave

## Overview

VaultKeepR syncs encrypted vaults via IPFS (Content Addressable Storage). Each device encrypts the vault with the user's master password (Argon2id t=3, m=64 MiB, p=4 → XChaCha20-Poly1305), uploads the ciphertext to IPFS, and stores the resulting CID (Content Identifier) locally. Other devices poll for CID changes and download/decrypt the latest vault.

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│                   VaultContext                    │
│  saveVault() → encryptVaultPayload() → upload    │
│  loadVault() ← decryptVault() ← download         │
└─────────┬────────────────────────┬───────────────┘
          │                        │
          ▼                        ▼
   ┌──────────────┐       ┌──────────────┐
   │  IpfsAutosave │       │   CidPoller   │
   │  (background) │       │  (background) │
   │  Auto-upload  │       │  Poll for     │
   │  on vault     │       │  CID changes  │
   │  mutation     │       │  from network  │
   └──────┬───────┘       └──────┬───────┘
          │                       │
          ▼                       ▼
   ┌──────────────┐       ┌──────────────┐
   │ ipfsSync.ts   │       │ ipfsSync.ts   │
   │ uploadToIpfs  │       │ loadFromIpfs  │
   │ saveToIpfs    │       │ mergeVaults   │
   └──────┬───────┘       └──────┬───────┘
          │                       │
          ▼                       ▼
   ┌──────────────────────────────────────┐
   │         @vaultkeepr/ipfs            │
   │   fetchFromStorage(cid)               │
   │   Pin via local IPFS node / Pinata    │
   └──────────────────────────────────────┘
```

---

## Module Breakdown

| Module | Purpose |
|---|---|
| `ipfsSync.ts` | Core sync logic: encrypt/decrypt vault, upload/download to IPFS, merge |
| `CidPoller.tsx` | Background CID polling — checks for remote vault updates |
| `IpfsAutosave.tsx` | Background autosave — uploads vault on mutation |
| `autosaveDelegation.ts` | API delegation for IPFS upload (signs a session token) |
| `unlockDelegation.ts` | Unlock delegation — caches wallet signature for sync |
| `autosavePref.ts` | Autosave preference storage |
| `cidPointer.ts` | CID pointer storage (current CID per address) |
| `vaultSignatureCache.ts` | Caches vault signatures to avoid redundant signing |
| `hashWasmSource.ts` | WASM hash source for Automerge (iOS only) |
| `syncMutex.ts` | Mutex for sync operations (iOS only) |

---

## Encryption Flow

### Save (Encrypt + Upload)

```
1. serializeVault(vault)           → JSON string (or CRDT binary if WASM available)
2. generateSaltArgon2()            → 16-byte random salt
3. deriveKeyFromPasswordArgon2(pwd, salt) → 32-byte symmetric key (via WebView Argon2)
4. encryptVault(plaintext, key)    → { ciphertext, nonce, commitment }
5. Build PasswordPayload:
   { ciphertext, nonce, salt: hex(salt), commitment, version: 4, updatedAt }
6. POST to /api/ipfs/upload with delegation signature
7. Receive CID from API
8. Store CID locally via cidPointer
```

### Load (Download + Decrypt)

```
1. fetchFromStorage(cid)           → raw JSON string from IPFS
2. Parse PasswordPayload           → { ciphertext, nonce, salt, commitment, version }
3. Try V4 (password-only):
   a. deriveKeyFromPasswordArgon2(pwd, salt)
   b. decryptVault(encrypted, key)
   c. If commitment mismatch → wrong password
4. Fallback V3 (password + signature):
   a. Normalize signature (64 bytes, no V-byte)
   b. deriveKeyFromPasswordAndSignatureArgon2(pwd, sig, salt)
   c. decryptVault(encrypted, key)
5. Parse decrypted payload:
   - If WASM available → CRDT binary format (Automerge)
   - Otherwise → JSON string format (legacy)
6. Return Vault object
```

### Merge (3-Way)

When both local and remote vaults have changed since last sync:

```
1. Load base snapshot (last successful sync state)
2. threeWayMerge(base, local, remote) → merged Vault
3. Field-level merge: detects which side changed each field
4. Deletions respected unless the other side modified the entry
```

---

## Autosave Delegation

IPFS uploads require authentication. The mobile app uses a delegation system:

### Autosave Delegation (primary)

1. User signs a delegation message: `formatAutosaveDelegationMessage(sessionId, expiryTimestamp)`
2. Delegation stored in Keychain: `{ signature, sessionId, expiryTimestamp, address }`
3. On upload: delegation included in API request body
4. Expiry: 7 days (`DELEGATION_HOURS = 24 * 7`)

### Unlock Delegation (fallback)

1. User signs: `VaultKeepR:\n{deviceId}\n{expiryTimestamp}`
2. Stored in Keychain: `{ signature, deviceId, expiryTimestamp }`
3. Used when autosave delegation is unavailable/expired
4. Default expiry: 168 hours (7 days), configurable: 24h / 7d / 14d / 30d

---

## CID Polling

`CidPoller.tsx` runs in the background and:

1. Reads the locally stored CID pointer
2. Fetches the remote CID from the API
3. If CID changed → downloads new vault from IPFS
4. Merges with local vault using 3-way merge
5. Saves merged result locally

---

## WebAssembly Handling

Hermes (React Native < 0.84) does not support WebAssembly natively. The sync module handles this:

1. `isWasmAvailable()` — tests real WASM support by compiling a minimal module
2. If WASM available → lazy-load `@vaultkeepr/sync` (Automerge CRDT)
3. If WASM unavailable → fall back to JSON vault format (no CRDT merge, full read/write)
4. `hashWasmSource.ts` provides a WASM-compatible hash source when available

---

## Storage Keys

| Key Pattern | Store | Purpose |
|---|---|---|
| `vault-keeper-cid-{address}` | AsyncStorage | Current CID pointer |
| `vault-keeper-backup-{address}` | AsyncStorage | Backup CID |
| `vault-keeper-last-updated-{address}` | AsyncStorage | Last sync timestamp |
| `vault-keeper-payload` | AsyncStorage | Encrypted vault ciphertext |
| `vaultkeeper-autosave-delegation-{address}` | Keychain | Autosave delegation token |
| `vaultkeeper-unlock-delegation-{address}` | Keychain | Unlock delegation token |
| `vaultKeeperUnlockDelegationHours` | AsyncStorage | Delegation duration pref |
