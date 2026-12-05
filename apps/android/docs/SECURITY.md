# VaultKeepR Android — Security

## Overview

The Android security model is nearly identical to iOS. This document covers **Android-specific differences**. For the full security architecture, see the iOS SECURITY.md.

---

## Android-Specific Differences

### Biometric Unlock

| Aspect | iOS | Android |
|---|---|---|
| Biometric API | iOS Keychain + Secure Enclave | Android Keystore + BiometricPrompt |
| Key protection | `WHEN_UNLOCKED_THIS_DEVICE_ONLY` + `BIOMETRY_CURRENT_SET` | `WHEN_UNLOCKED_THIS_DEVICE_ONLY` |
| Biometric change | `BIOMETRY_CURRENT_SET` invalidates keys | Keys persist across biometric changes |
| Fallback | Passcode (same as device passcode) | Device credential (PIN/pattern/password) |

### Keychain vs AsyncStorage

On iOS, sensitive delegation tokens are stored in Keychain with biometric protection. On Android, the same tokens are stored in Keychain (`delegationStorage.ts`) with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` accessibility. Both platforms use hardware-backed key storage.

### Jailbreak / Root Detection

`useDeviceSecurity.ts` checks for:
- iOS: jailbreak detection (file system checks)
- Android: root detection (su binary check, Magisk detection)

---

## Cryptographic Stack

Same as iOS — see `apps/ios/docs/SECURITY.md` for full details.

| Layer | Algorithm |
|---|---|
| KDF | Argon2id (t=3, m=64 MiB, p=4, dkLen=32) |
| Encryption | XChaCha20-Poly1305 (24-byte nonce, 32-byte key, HMAC-SHA256 commitment) |
| Hashing | SHA-256, SHA-512 |
| Signatures | Ed25519, secp256k1 |
| Mnemonic | BIP-39 (24 words) |

---

## Key Cache & Auto-Lock

Same as iOS — 15-minute TTL with auto-purge on inactivity. `markKeyCacheActivity()` resets the timer on user interaction.

---

## Breach Check (Have I Been Pwned) — k-Anonymity

Password breach detection (`getPwnedPasswordCount` in `@vaultkeepr/core`) uses the HIBP range API (`api.pwnedpasswords.com/range/`) with the k-anonymity model:

1. The password is SHA-1 hashed **locally** (never transmitted as-is, no account context attached).
2. Only the **first 5 characters of the hex-encoded SHA-1 hash** (the prefix) are sent over TLS.
3. The server responds with ~800 candidate hash suffixes; the full suffix is matched **on-device**, so the server never learns the complete hash.
4. The request sets `Add-Padding: true` so response size is randomized, preventing traffic-analysis correlation.

Consequence: a network observer sees only a 5-character hash prefix shared with hundreds of other passwords; the HIBP server never receives the password or its full hash.

---

## Security Invariants

Same as iOS:

1. Never transmit plaintext
2. Hardware-backed keys (Android Keystore)
3. Auto-purge cached keys after 15 minutes
4. Wrong-password detection via commitment field
5. Argon2 in WebView to avoid UI freezes
