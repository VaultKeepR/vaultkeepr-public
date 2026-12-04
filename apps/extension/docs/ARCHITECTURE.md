# VaultKeepR Extension — Architecture

## Overview

The VaultKeepR browser extension is a Manifest V3 cross-platform password manager built as part of the VaultKeepR monorepo. It targets **Chrome** (MV3 service worker). Firefox support was discontinued with 1.8.11 (decision 2026-10-20) and its code paths were removed.

### Key Characteristics

- **Zero-knowledge architecture**: master password never leaves the client; vault is encrypted before upload to IPFS.
- **Dynamic Identity**: a deterministic "Hidden Wallet" (secp256k1 keypair via HMAC + Argon2id) is derived from the master password, enabling decentralized authentication without a server.
- **Multi-layered phishing protection**: MetaMask-backed blocklist + local heuristic engine (URL/content/technical analysis).
- **WebAuthn passkey management**: software passkeys generated and stored inside the vault; replaces hardware authenticators.
- **IPFS-based sync**: vault is stored encrypted on IPFS; CID is published via a relay API.
- **Account Abstraction (ERC-4337)**: smart account identity on Base L2 for wallet-based authentication (replaces legacy WalletConnect).

---

## Project Structure

```
apps/extension/
  background-src/        # Service worker source (modular ES modules)
    index.js             # Entry point — orchestrates all modules
    messaging.js         # Runtime message handlers (the largest module)
    vault-sync.js        # IPFS vault sync, encryption, CRDT merge
    navigation.js        # Badge, context menus, key shortcuts
    storage.js           # chrome.storage helpers (local + session)
    phishing.js          # Phishing detection engine (MetaMask-based)
    dapp-tracking.js     # Crypto dApp visit tracking
    utils.js             # Pure utility functions
  content-src/           # Content script source (TypeScript)
    main.ts             # Entry point — lazy-load architecture
    autosave-observer.ts # MutationObserver, form intercept, inline triggers
    overlay-ui.ts       # Credential overlay UI (login, save, TOTP, etc.)
    fill-handler.ts     # Form fill engine (React/Vue/Angular compatible)
    login-detect.ts      # Login form detection engine (heuristic scoring)
    card-detect.ts       # Credit card field detection
    identity-detect.ts   # Identity form field detection
    identity-fill.ts     # Identity form filling
    password-gen.ts      # Password generation (re-exports from @vaultkeepr/core)
    totp-gen.ts          # TOTP code generation (re-exports from @vaultkeepr/core)
    phishing-detect.ts   # Client-side phishing heuristic engine
    phishing-warning.ts  # Full-screen phishing warning overlay UI
    webauthn-content.ts   # WebAuthn bridge (ISOLATED world) — shows passkey overlays
    webauthn-page-script.ts # WebAuthn monkey-patch (MAIN world) — intercepts credentials API
    dapp-registry.ts     # Known dApps registry (100+ entries)
    dom-query.ts         # Shadow DOM-aware querySelectorAll
    vk-mutate.ts         # Mutation suppression flag
    scoring-training.ts  # Field detection scoring validation harness
    utils.ts             # Shared content script utilities
    field-capture.ts     # Debug field capture tool
  popup-src/             # React popup app (Vite + React 19)
    src/
      App.tsx            # Root component — routing, onboarding tour
      main.tsx           # Vite entry point
      types.ts           # VaultEntry, Identity, GroupId types
      context/           # React contexts (Vault, Locale, Demo, AutosaveQr)
      hooks/             # Custom hooks (15 hooks)
      components/        # 50+ UI components
        locked/          # Locked/unlock screen components
      lib/               # Library modules (23 modules)
      styles/            # CSS files
      utils/             # Utilities
  lib/
    prf-password-crypto.js # XChaCha20-Poly1305 PRF key encryption for biometric passkey unlock
  scripts/               # Build/dev scripts (7 scripts)
  background-core-only.js # Minimal background for testing
  background-minimal.js   # Minimal background variant
  background-static.js    # Static background for testing
  background-src.deprecated.js  # Removed — legacy monolithic background (prefer background-src/index.js)
  automerge-async.js      # Automerge async wrapper for CRDT merge
  build.js                # esbuild build orchestration
  slm-background.ts       # SLM (Small Language Model) for TOS analysis
  slm-engine.ts           # SLM inference engine
  offscreen.ts            # Offscreen document script (Readability + SLM)
  config.js               # Runtime config (injected by build.js)
  config.json             # Static config (vaultAppUrl, WalletConnect project ID, etc.)
  manifest.json           # Chrome manifest
  - ~~`rules.json`~~            — DNR rules for WalletConnect origin spoofing *(removed in v1.6.5)*
```

---

## Build Pipeline

The `build.js` script (Node.js + esbuild) orchestrates:

1. **Clean** the dist directory
2. **Build popup** (`npm run build` in `popup-src/` via Vite with `VITE_OUT_DIR`)
3. **Build background** — three modes:
   - **Modular** (default): `background-src/index.js` → bundled ES modules
   - **Monolith** (fallback, deprecated): `background-src.deprecated.js` monolithic file
   - **Static/Core-only** (env flags `STATIC_BG=1` / `CORE_ONLY_BG=1`)
4. **Copy Automerge WASM** base64 blob as external file
5. **Generate manifest** with dynamic version
6. **Build content script** from `content-src/main.ts`
7. **Build WebAuthn page script** (MAIN world injection)
8. **Build offscreen document** (Chrome only — Readability + SLM engine)
9. **Copy icons, config, DNR rules**

Build variants: `npm run build` (Chrome → `dist/`). Firefox is no longer built from 1.8.11; `build.js --firefox` stays in the code, unmaintained.

---

## Runtime Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Service Worker                      │
│  (background-src/index.js)                          │
│                                                      │
│  ┌──────────┐  ┌──────────┐  ┌───────────────────┐  │
│  │  Storage  │  │  Phishing│  │  Vault Sync        │  │
│  │  (local)  │  │  (webNav)│  │  (IPFS + API)      │  │
│  └──────────┘  └──────────┘  └───────────────────┘  │
│  ┌──────────┐  ┌──────────┐  ┌───────────────────┐  │
│  │ Messaging │  │ Navigation│  │  dApp Tracking    │  │
│  │ (runtime) │  │ (badge)   │  │  (webNav)         │  │
│  └──────────┘  └──────────┘  └───────────────────┘  │
│                                                      │
│           chrome.runtime.onMessage                   │
└──────────────────────┬──────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        ▼              ▼              ▼
┌──────────────┐ ┌────────────┐ ┌──────────────┐
│  Popup (React) │ │Content Script│ │ Offscreen Doc │
│  popup-src/    │ │ content-src/ │ │ offscreen.ts  │
│  (action popup)│ │ (injected)   │ │ (SLM/TOS)    │
└──────────────┘ └────────────┘ └──────────────┘
```

### Communication Flow

1. **Popup ↔ Background**: `chrome.runtime.sendMessage()` — typed message protocol (50+ message types)
2. **Content Script ↔ Background**: `chrome.runtime.sendMessage()` + `chrome.tabs.sendMessage()`
3. **Page Script ↔ Content Script (WebAuthn)**: `window.postMessage()` via `vk-webauthn` channel
4. **Web App ↔ Content Script (vault sync)**: `window.postMessage()` via `vault-keeper` origin-verified channel
5. **Offscreen ↔ Background**: `chrome.runtime.sendMessage()`

### Security Boundaries

| Boundary | Mechanism |
|---|---|
| Extension ↔ Web page | `window.postMessage()` with origin validation + channel filtering |
| MAIN world ↔ ISOLATED world | Two content scripts (`webauthn-page-script.ts` runs at `document_start` in MAIN) |
| popup ↔ background | `chrome.runtime.sendMessage()` — extension internal, sanitized for BigInt/circular refs |
| Encrypted vault at rest | XChaCha20-Poly1305 + Argon2id-derived key, never stored plaintext |
| Passkey PRF storage | XChaCha20-Poly1305 wrapped with HKDF-SHA256 from WebAuthn PRF key |

---

## Storage Architecture

### chrome.storage.local (persistent)

| Key | Type | Purpose |
|---|---|---|
| `vaultKeeperSecretKey` | string (hex) | 32-byte random salt for Hidden Wallet derivation |
| `vaultKeeperUnlockDelegation` | object | Cached unlock signature + expiry |
| `vaultKeeperAutosaveDelegation` | object | Autosave delegation (signature, sessionId, expiryTimestamp) |
| `vaultKeeperCustomFolders` | string[] | User-defined custom folder names |
| `vaultKeeperPhishingConfig` | object | Cached phishing blocklist (too large for session) |
| `vk_dapp_visits` | object | dApp visit history |
| `vaultKeeperStorachaSync` | object | IPFS sync metadata (CID, address, timestamps) |
| `vaultKeeperExtensionBackup` | string | Encrypted local vault backup |
| `vaultKeeperPendingOps` | array | Pending CRUD operations (offline queue) |
| `vaultKeeperUnlockDelegationHours` | number | Delegation expiry (24/168/336/720 hours) |
| `vaultKeeperPremiumUntil` | string | Premium subscription expiry date |
| `vaultKeeperGeneratedPasswords` | string (JSON) | Last 50 generated passwords (history) |
| `vaultKeeperPrfCredentials` | array | Enrolled passkey PRF credentials |
| `vaultKeeperPrfCachedEntries` | array | Vault entries cached for PRF unlock |
| `vaultKeeperPrfCachedPassword` | string (JSON) | Master password encrypted with PRF key |
| `vaultkeeper_locale` | string | User language preference ("en" or "fr") |

### chrome.storage.session (volatile, cleared on service worker restart)

| Key | Type | Purpose |
|---|---|---|
| `vaultEntries` | VaultEntry[] | Decrypted vault entries (in-memory cache) |
| `vaultLocked` | boolean | Vault lock state |
| `vaultKeeperCachedPassword` | string | Cached master password (cleared on lock) |
| `vaultKeeperCachedSignature` | object | Cached wallet unlock signature |
| `vaultKeeperIpfsMasterPassword` | string | IPFS master password (used for autosave) |
| `vaultKeeperSAAddress` | string | Smart Account address |

---

## Message Protocol

The extension defines ~60 message types exchanged between popup, content script, and background. All messages are typed objects with a `type` field.

### Key Message Categories

| Category | Types |
|---|---|
| **Vault CRUD** | `SAVE_ENTRY`, `ADD_ENTRY`, `UPDATE_ENTRY`, `DELETE_ENTRY`, `GET_VAULT_ENTRIES` |
| **Auth** | `CREATE_LOCAL_VAULT`, `UNLOCK_FROM_IPFS`, `LOCK_VAULT`, `GET_EXTENSION_CONNECTED` |
| **Delegation** | `SIGN_UNLOCK_DELEGATION`, `SIGN_AUTOSAVE_DELEGATION`, `STORE_UNLOCK_DELEGATION`, `GET_UNLOCK_DELEGATION_STATUS`, `RENEW_UNLOCK_DELEGATION`, `GET_AUTOSAVE_DELEGATION` |
| **IPFS Sync** | `UPLOAD_TO_IPFS`, `LOAD_FROM_IPFS`, `SYNC_FROM_IPFS`, `UPLOAD_TO_STORACHA`, `REQUEST_IPFS_AUTOSAVE`, `GET_LAST_UPLOAD_STATUS`, `GET_STORACHA_SYNC` |
| **Passkeys** | `PASSKEY_CREATE`, `PASSKEY_GET`, `PASSKEY_CHECK_AVAILABLE`, `PASSKEY_DELETE`, `PASSKEY_PRF_ENROLL`, `PASSKEY_PRF_UNLOCK`, `PASSKEY_PRF_DELETE` |
| **Content Script** | `FILL`, `FILL_CARD`, `FILL_IDENTITY`, `COLLECT_CREDENTIALS`, `LOGIN_FORM_DETECTED`, `PENDING_CREDENTIAL_BEFORE_UNLOAD`, `IFRAME_CARD_FIELD_FOCUSED`, `IFRAME_LOGIN_FIELD_FOCUSED`, `SHOW_CARD_OVERLAY`, `SHOW_LOGIN_OVERLAY_FROM_IFRAME` |
| **Phishing** | `VK_PHISHING_WARNING` |
| **SLM/TOS** | `ASK_SLM_TOS`, `ASK_SLM_TOS_URL`, `SLM_PROGRESS` |
| **dApp** | `CREATE_ALIAS_AND_ENTRY` |
| **Legacy** | `LEGACY_REGISTER`, `LEGACY_REVOKE`, `LEGACY_HEARTBEAT` |
| **WalletConnect (deprecated)** | `WC_CONNECT`, `WC_DISCONNECT`, `WC_SIGN_MESSAGE`, etc. — all return error "WalletConnect supprime" |
| **Smart Account** | `GET_SA_ADDRESS` |

See [MESSAGE_PROTOCOL.md](MESSAGE_PROTOCOL.md) for full type signatures.

---

## Key Security Design Decisions

1. **Argon2id > keccak256**: v2 Hidden Wallet derivation uses Argon2id (memory-hard), replacing legacy keccak256. Migration path is handled transparently in `UNLOCK_FROM_IPFS`.
2. **No WalletConnect**: deprecated in favor of Account Abstraction smart accounts. All WC handlers return errors.
3. **PRF biometric unlock**: master password is encrypted with XChaCha20-Poly1305 using a key derived from the WebAuthn PRF extension, enabling biometric unlock without storing the master password.
4. **CRDT merge via Automerge**: when syncing, remote and local vaults are merged using Automerge CRDT, minimizing conflicts.
5. **Origin-verified postMessage**: web app ↔ extension communication validates `event.origin` against a whitelist (`app.vaultkeepr.xyz`, `localhost`).
