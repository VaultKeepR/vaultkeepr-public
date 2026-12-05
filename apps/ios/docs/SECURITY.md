# VaultKeepR iOS — Security

## Overview

VaultKeepR stores all vault data encrypted on-device using **XChaCha20-Poly1305** (AEAD, 24-byte nonce, 32-byte key) with **Argon2id** key derivation (t=3, m=64 MiB, p=4). Biometric unlock (Face ID / Touch ID) is supported via iOS Keychain. The app never transmits plaintext vault data.

> Note: this document previously referred to "AES-256-GCM". The actual implementation in `@vaultkeepr/core` is **XChaCha20-Poly1305** from `@noble/ciphers/chacha.js`. The label "AES" in older Keychain entries refers to the 32-byte symmetric key length, not the AES algorithm.

---

## Cryptographic Stack

| Layer | Algorithm | Implementation |
|---|---|---|
| KDF | Argon2id (t=3, m=64 MiB, p=4, dkLen=32) | `@vaultkeepr/core` via `Argon2WebView` (hash-wasm) |
| Encryption | XChaCha20-Poly1305 | `@vaultkeepr/core` (`@noble/ciphers/chacha.js`) |
| Commitment | HMAC-SHA256 | `@noble/hashes` |
| Hashing | SHA-256, SHA-512 | `@noble/hashes` |
| Signatures | Ed25519, secp256k1 | `@noble/curves` |
| Mnemonic | BIP-39 (24 words) | `@vaultkeepr/core` |

---

## Key Derivation

### Master Password → ChaCha20 Key

```
password + salt (16 bytes random)
  → Argon2id(memory=64 MiB, iterations=3, parallelism=4)
  → 32-byte symmetric key
```

The Argon2 computation runs in a WebView (`Argon2WebView.tsx`) to avoid blocking the JS thread. The WebView posts the derived key back to the main thread via `onMessage`. Default options: `{ t: 3, m: 65536, p: 4, dkLen: 32 }`.

### Vault Encryption

```
plaintext (serialized vault JSON)
  + 32-byte symmetric key
  + random 24-byte nonce
  → XChaCha20-Poly1305(key, nonce, plaintext)
  → { ciphertext (incl. 16-byte Poly1305 tag), nonce, commitment }
```

The `commitment` field (v2+) is `HMAC-SHA256(key, "vaultkeepr-v3-commitment" || ciphertext)` and enables wrong-password detection without decrypting.

---

## Biometric Unlock (Face ID / Touch ID)

### Enrollment

1. User unlocks vault with master password
2. `setBiometricPrefEnabled(true, password)` stores:
   - Derived symmetric key in Keychain (`vaultKeeperBiometricKey`)
   - Password in Keychain (`vaultKeeperBiometricPassword`)
   - Combined entry (`vaultKeeperBiometricCombined`) — single Face ID prompt
3. Keychain options:
   - `accessControl: BIOMETRY_CURRENT_SET` — requires current biometric
   - `accessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY` — never backed up

### Unlock

1. `getBiometricCombined()` reads combined entry from Keychain
2. iOS presents Face ID / Touch ID prompt
3. On success: returns `{ key: Uint8Array, pwd: string }`
4. Vault decrypted with stored key, no password entry needed

### Security Properties

- Keys are hardware-protected (Secure Enclave on iOS)
- `WHEN_UNLOCKED_THIS_DEVICE_ONLY` — keys never leave the device, not backed up
- `BIOMETRY_CURRENT_SET` — if biometric enrollment changes, keys are invalidated
- Combined entry avoids double Face ID prompt (legacy migration path exists)

---

## Key Cache & Auto-Lock

The derived symmetric key is cached in memory for fast vault access:

```
┌─────────────────────────────────────────────┐
│  Key Cache (in-memory)                      │
│  _cachedKey: Uint8Array | null              │
│  _cachedSalt: Uint8Array | null             │
│  TTL: 15 minutes (KEY_CACHE_TTL_MS)         │
│  Auto-purge: zeroed + nulled on timeout     │
│  Activity: reset on vault read/write        │
└─────────────────────────────────────────────┘
```

- `markKeyCacheActivity()` — resets the 15-minute timer on user interaction
- `clearKeyCache()` — immediately wipes key (on lock/logout)
- `hasCachedKey()` — checks if key is available (for biometric gate)

---

## Delegation Tokens

### Autosave Delegation

Used for IPFS upload authentication without re-prompting for wallet signature:

```
Message: formatAutosaveDelegationMessage(sessionId, expiryTimestamp)
Stored: { signature, sessionId, expiryTimestamp, address }
Location: Keychain (vaultkeeper-autosave-delegation-{address})
Expiry: 7 days
```

### Unlock Delegation

Used for IPFS sync when autosave delegation is unavailable:

```
Message: "VaultKeepR déchiffrement délégué\n{deviceId}\n{expiryTimestamp}"
Stored: { signature, deviceId, expiryTimestamp }
Location: Keychain (vaultkeeper-unlock-delegation-{address})
Expiry: configurable (24h / 7d / 14d / 30d), default 7d
```

Both delegation types are stored in iOS Keychain with biometric protection.

---

## Passkey Wallet

Passkeys (FIDO2/WebAuthn) can be used to derive an Ethereum wallet:

```
PRF secret (from passkey authentication)
  → HKDF-SHA256("vk-stealth-signing-v1")
  → 32-byte key material
  → secp256k1 scalar reduction
  → Ethereum private key
  → Stealth signer (address + signMessage)
```

This enables passwordless vault unlock + Ethereum signing without a mnemonic.

---

## NFC Passport

The app can read MRZ (Machine Readable Zone) and NFC chips from biometric passports:

1. User taps passport to phone NFC reader
2. `NFCPassportReader` pod reads passport data
3. MRZ + NFC chip data used for vault encryption (optional)
4. `nfc.ts` manages the NFC session state

---

## Data Storage

### AsyncStorage (non-sensitive)

| Key | Purpose |
|---|---|
| `vault-keeper-payload` | Encrypted vault ciphertext |
| `vault-keeper-cid-{addr}` | Current IPFS CID pointer |
| `vaultkeeper_onboarding_done` | Onboarding completion flag |
| `vaultKeeperBiometricPref` | Biometric enabled flag |
| `vaultKeeperUnlockDelegationHours` | Delegation duration |

### Keychain (sensitive)

| Service | Purpose |
|---|---|
| `vaultKeeperBiometricKey` | 32-byte symmetric key (biometric-protected) |
| `vaultKeeperBiometricPassword` | Master password (biometric-protected) |
| `vaultKeeperBiometricCombined` | Combined key+password (single prompt) |
| `vaultkeeper-autosave-delegation-{addr}` | Autosave delegation token |
| `vaultkeeper-unlock-delegation-{addr}` | Unlock delegation token |

---

## Security Invariants

1. **Never transmit plaintext** — all network operations use encrypted payloads
2. **Hardware-backed keys** — Keychain items use Secure Enclave biometric protection
3. **Auto-purge** — cached keys zeroed after 15 minutes of inactivity
4. **Device-only** — `WHEN_UNLOCKED_THIS_DEVICE_ONLY` prevents key export/backup
5. **Wrong-password detection** — commitment field in v2+ vaults detects wrong password without decrypting
6. **Argon2 in WebView** — 64MB Argon2id runs off the main thread to prevent UI freezes
