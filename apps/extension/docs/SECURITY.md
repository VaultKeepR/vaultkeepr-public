# VaultKeepR Extension — Security Model

## Core Security Principles

1. **Zero-Knowledge**: the server never sees plaintext passwords or master passwords. All encryption/decryption happens client-side.
2. **Deterministic Identity**: the "Hidden Wallet" (Ed25519 keypair) is deterministically derived from the master password via Argon2id + a random SecretKey. No server-side accounts.
3. **Defense in Depth**: multiple layers of protection — CSP, origin verification, sanitization, memory-hard KDF, authenticated encryption.
4. **Ephemeral Session State**: decrypted entries live only in `chrome.storage.session` (cleared on service worker restart).

---

## Encryption

### Vault Encryption (XChaCha20-Poly1305 + Argon2id)

| Component | Algorithm | Parameters |
|---|---|---|
| Key derivation | Argon2id | t=3, m=64 MiB (65536 KiB), p=4, dkLen=32, salt=16 bytes random |
| Payload encryption | XChaCha20-Poly1305 | 24-byte nonce, 32-byte key, HMAC-SHA256 commitment (domain="vaultkeepr-v3-commitment") |
| Hidden Wallet | Argon2id → Ed25519 | Deterministic keypair for signing |
| Legacy (v1) | keccak256 | Legacy wallet derivation (migrated to Argon2id) |

### PRF Password Encryption (HKDF-SHA256 + XChaCha20-Poly1305)

```
PRF key (from WebAuthn)
    → HKDF-SHA256 (salt=credentialId, info="passkey-private-key", len=32)
    → XChaCha20-Poly1305 sub-key (32 bytes)
    → Encrypt master password
    → Store as JSON blob v2 (includes credentialId as AAD)
```

### TOTP Secret

Stored as `totpSecret` field in vault entries alongside credentials. Not separately encrypted (vault-level encryption covers it).

---

## Authentication Flow

### Unlock from IPFS

```
User enters master password
    → Derive Hidden Wallet (Argon2id → Ed25519)
    → Sign unlock message "VaultKeepR:<address>"
    → Fetch CID from API (authenticated with signature)
    → Download encrypted blob from IPFS
    → Decrypt with XChaCha20-Poly1305 (key derived from password via Argon2id t=3, m=64 MiB, p=4)
    → If v3 payload: requires wallet signature for decryption
    → Store entries in chrome.storage.session
    → Optionally set up autosave delegation
```

### Address Migration (Backward Compatibility)

The `UNLOCK_FROM_IPFS` handler tries 3 wallet derivation schemes in order:

1. v2 Argon2id + SecretKey (current, preferred)
2. v1 keccak256 + SecretKey (legacy, migrated on success)
3. WalletConnect (deprecated, last resort)

On successful migration, the vault is re-uploaded under the v2 address.

---

## Storage Security

### chrome.storage.local

| Data | Protection |
|---|---|
| Vault entries | NEVER stored in local — only in session |
| Master password | NEVER stored plaintext in local |
| PRF-cached password | XChaCha20-Poly1305 encrypted with HKDF-derived sub-key from PRF |
| Delegation signatures | Stored as-is (expiry-bound, signed messages) |
| Phishing config | Public blocklist data |
| dApp visits | Non-sensitive metadata |
| Secret Key | 32 random bytes — needed for Hidden Wallet derivation |

### chrome.storage.session

| Data | Lifetime |
|---|---|
| Decrypted entries | Cleared on service worker restart or explicit lock |
| Cached password | In-memory only, cleared on lock |
| Cached signature | In-memory only, cleared on lock |

### SecretKey

A random 32-byte hex string generated once per vault. It acts as a salt/pepper for Hidden Wallet derivation. If an attacker obtains the master password but NOT the SecretKey, they cannot derive the Hidden Wallet. The SecretKey is stored in `chrome.storage.local` — same storage level as the encrypted backup, so this is defense-in-depth rather than absolute separation.

---

## Communication Security

### Chrome Runtime Messages

All `chrome.runtime.sendMessage()` and `chrome.tabs.sendMessage()` calls are internal to the extension. Messages are sanitized with `sanitizeForChromeMessage()` to strip BigInt, functions, and circular references before serialization.

### postMessage (Content Script ↔ Web App)

```typescript
// SECURITY [M-6]: Whitelist of allowed origins
const allowedOrigins = new Set([
  "https://app.vaultkeepr.xyz",
  "http://localhost:3000",
  "http://localhost:5173",
]);

window.addEventListener("message", (event) => {
  if (!allowedOrigins.has(event.origin)) return;
  // ...
});
```

### postMessage (Content Script ↔ Page Script — WebAuthn)

```typescript
// SECURITY [H-4]: use specific origin instead of "*"
window.postMessage(data, window.location.origin);
```

---

## Manifest Security

### Content Security Policy

```json
{
  "extension_pages": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https:; img-src 'self' data: https:; object-src 'none'; frame-src 'none'; base-uri 'self'"
}
```

Key restrictions:
- `object-src 'none'` — no plugin execution
- `frame-src 'none'` — extension pages cannot embed iframes
- `base-uri 'self'` — prevents base URI injection
- `script-src 'self' 'wasm-unsafe-eval'` — only extension scripts + WebAssembly (Automerge)

### Permissions

The manifest requests the minimum necessary permissions:
- `storage` — vault persistence
- `activeTab` + `tabs` — tab interaction for autofill
- `scripting` — execute inline scripts for keyboard shortcuts
- `webNavigation` — phishing detection + dApp tracking
- ~~`declarativeNetRequest` — WalletConnect origin spoofing rules~~ *(removed in v1.6.5 -- WC deprecated)*
- `offscreen` — SLM engine (Chrome only)
- `alarms` — periodic sync + phishing refresh
- `notifications` — sync status notifications
- `contextMenus` — right-click autofill

### Host Permissions

- `https://app.vaultkeepr.xyz/*` — vault web app (postMessage bridge)
- `https://ipfs.vaultkeepr.xyz/*` — IPFS gateway
- `https://api.pwnedpasswords.com/*` — breach check
- `https://raw.githubusercontent.com/*` — MetaMask phishing config
- `https://*/*` + `http://*/*` — required for content script injection + autofill on all sites

---

## WalletConnect Deprecation

WalletConnect is officially deprecated. All WC message handlers return:
```json
{ "error": "WalletConnect supprime. Utilisez Account Abstraction pour signer." }
```

The DNR rules (`rules.json`) that spoofed the Origin header for WC WebSocket connections were removed in v1.6.5, along with the `declarativeNetRequest` and `declarativeNetRequestWithHostAccess` permissions.

---

## SLM / TOS Analysis

The SLM engine runs in a Chrome offscreen document (separate from the service worker). It has access to `DOMParser` and `Readability` for TOS text extraction. The engine loads model weights from the extension package and performs inference locally — no data leaves the device.

**Security considerations:**
- SLM progress messages are relayed via `SLM_PROGRESS` and displayed using `textContent` (not innerHTML) — injection-safe
- TOS text is extracted from fetched HTML, not user-provided

---

## Phishing Protection (Multi-Layer)

1. **Background blocklist** — MetaMask `eth-phishing-detect` config + embedded fallback (50+ domains)
2. **Background fuzzy matching** — Levenshtein distance on hostnames against 20 high-value targets
3. **Content script heuristic** — URL analysis + content analysis (urgency/reward/threat keywords) + technical analysis (form actions, hidden inputs, iframes)
4. **Whitelist** — known safe domains override all other checks

---

## Security Bug References

Throughout the codebase, security-related code is annotated with reference tags:

| Tag | Description |
|---|---|
| `[S-1]` | AAD (Additional Authenticated Data) for cryptographic binding |
| `[M-4]` | Encrypt/decrypt master password for PRF storage |
| `[M-5]` | Use `crypto.randomUUID()` for unpredictable request IDs |
| `[M-6]` | Origin whitelist validation for postMessage |
| `[H-2]` | Credentials NOT included in CustomEvent detail to prevent page script interception |
| `[H-3]` | Use `textContent` instead of `innerHTML` for untrusted data |
| `[H-4]` | Use specific origin instead of `*` in postMessage