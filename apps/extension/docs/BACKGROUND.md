# VaultKeepR Extension — Background Service Worker

## Overview

The background script is the central orchestrator. It's implemented as a modular ES module bundle (entry point: `background-src/index.js`) that imports and initializes 7 specialized modules.

### Modular Architecture (Extracted from Monolith)

The original `background-src.js` was a single ~5500-line file. It has been split into 7 focused modules (the deprecated monolith has since been removed):

| Module | Lines | Dependencies | Responsibility |
|---|---|---|---|
| `utils.js` | 187 | none | Pure utility functions (URL matching, password gen, sanitization) |
| `storage.js` | 272 | none | chrome.storage helpers (local + session get/set/remove) |
| `phishing.js` | 400+ | none | Phishing detection engine (MetaMask blocklist + fuzzy matching) |
| `dapp-tracking.js` | 620+ | none | Crypto dApp visit tracking (50+ dApps in embedded registry) |
| `messaging.js` | ~2200 | utils, storage, vault-sync, @vaultkeepr/core | All chrome.runtime.onMessage handlers |
| `navigation.js` | 325 | utils, storage | Badge, context menus, keyboard shortcuts, tab lifecycle |
| `vault-sync.js` | ~1700 | utils, storage | IPFS vault sync, encryption, CRDT merge |

## Module Details

### `storage.js` — Storage Helpers

Pure functions that wrap `chrome.storage.local` and `chrome.storage.session`. No business logic.

**Exports:**
- `STORAGE_KEYS` — centralized map of all storage key names
- `getVaultEntries()` — gets entries from session, checks lock state and premium
- Secret Key helpers: `getStoredSecretKey()`, `generateAndStoreSecretKey()`
- Delegation helpers: `getAutosaveDelegation()`, `getStoredUnlockDelegation()`, `getUnlockDelegationHours()`, `setStoredUnlockDelegation()`, `getUnlockDelegationUiStatus()`
- Pending ops helpers: `getPendingOps()`, `appendPendingOp()`, `clearPendingOps()`
- Generic: `getLocal()`, `setLocal()`, `removeLocal()`, `getSession()`, `setSession()`, `clearSession()`

### `utils.js` — Pure Utility Functions

Stateless, no side effects, no external dependencies.

**Key functions:**
- `isVaultKeeperTab(url)` — check if a tab belongs to vaultkeepr.xyz/localhost
- `sanitizeForChromeMessage(obj)` — strip BigInt, functions, circular refs, symbols
- `isIframeOriginAllowed(url)` — block about:blank, data:, blob: URLs
- `urlMatchesEntry(entryUrl, pageUrl)` — compare by hostname (www-agnostic)
- `generatePasswordForAlias(length)` — CSPRNG password with guaranteed char classes
- `uniformRandomBg(max)` — cryptographically secure uniform random integer
- `withWalletSignTimeout(promise, timeoutMs)` — promise race with timeout
- `waitForTabLoad(tabId, timeoutMs)` — wait for tab to complete loading

### `phishing.js` — Phishing Detection Engine

Based on MetaMask's `eth-phishing-detect` (MIT license). Runs in the background via `webNavigation.onCommitted`.

**Detection layers:**
1. **Exact blacklist** — checks hostname against local + MetaMask blocklist
2. **Fuzzy matching** — Levenshtein distance ≤ tolerance against fuzzylist (typosquatting)
3. **Whitelist override** — known safe domains (metamask.io, coinbase.com, vaultkeepr.xyz, etc.)

**Data sources:**
- Embedded fallback: 50+ phishing domains + 20 fuzzy targets
- MetaMask config: fetched from `raw.githubusercontent.com`, cached for 6 hours, refreshed via alarm every 6h

**On block:** sends `VK_PHISHING_WARNING` message to the tab content script, which shows a full-screen glassmorphism warning overlay.

### `dapp-tracking.js` — dApp Credential Tracking

Tracks user visits to 50+ known crypto dApps. Embedded registry covering: DEXes, lending, NFT marketplaces, bridges, yield protocols, DAOs, wallets, socials.

- Records visits via `webNavigation.onCompleted`
- Associates visits with connected wallet address (if available)
- Throttled: max 1 record per dApp per 5 minutes
- Stored in `vk_dapp_visits` (chrome.storage.local)

### `navigation.js` — Badge & UI Handlers

**Badge states (priority order):**
1. ! (red) — sync error
2. Count (blue) — syncing in progress
3. Count (red) — matching credentials for this tab
4. checkmark (green) — sync success (auto-clears after 5s)

**Tab listeners:** refresh badge on `onActivated`, `onUpdated`, cleanup on `onRemoved`

**Context menus:** right-click "VaultKeepR — Autofill" and "VaultKeepR — Generate password" on editable fields

**Keyboard shortcuts:** `Ctrl+Shift+L` (autofill), `Ctrl+Shift+G` (open generator)

### `messaging.js` — Message Handlers

This is the largest module (~2200 lines). It registers 3 `chrome.runtime.onMessage` listeners:

1. **Listener 1** — handles `WC_PING` and `RELOAD_IPFS_GATEWAYS`
2. **Listener 2** — main handler with `sanitizeForChromeMessage()` wrapper, handles ~50 message types
3. **Listener 3** — handles `VAULT_DECRYPT_RESULT` (no sanitize wrapper needed)

See [MESSAGE_PROTOCOL.md](MESSAGE_PROTOCOL.md) for the complete message type reference.

**Key internal functions:**
- `applyPendingOpsToEntries(entries, ops)` — merge pending ops into entry list
- `saveEntryToVault(data, mode)` — save with pending ops + autosave trigger
- `refreshTabBadge(tabId, url)` — per-tab badge count

### `vault-sync.js` — Vault Synchronization

This is the most complex module. It handles:

**IPFS Gateway loading:** fetches gateway list from API, falls back to embedded list

**Vault upload pipeline (`uploadToIpfsFromExtension`):**
1. Serialize vault entries + metadata → JSON
2. Encrypt with XChaCha20-Poly1305 (key derived from password via Argon2id)
3. Upload encrypted blob to IPFS via API
4. Publish CID on-chain via relay
5. Save sync metadata to Storacha

**Vault download pipeline (`fetchVaultFromIpfs` + `decryptVaultPayload`):**
1. Fetch CID from API (authenticated via wallet signature)
2. Download encrypted blob from IPFS
3. Decrypt and parse (supports v1/v2/v3 payload formats)
4. CRDT merge with local state (Automerge)
5. Restore metadata (PRF credentials, secure documents, cloud files)

**Autosave:** periodic save via `performExtensionIpfsAutosave()` with debounce, snapshot diffing (only upload if entries changed)

**Sync flow (`pollCidAndSyncFromTab`):**
1. Fetch remote CID from API
2. Compare with local sync state
3. If remote is newer: download, decrypt, CRDT merge, update local
4. If local is newer: upload to IPFS
5. If conflict: prompt user or auto-merge

**Address migration:** supports 3 wallet derivation schemes for backward compatibility:
1. v2: Argon2id hidden wallet (current)
2. v1: keccak256 + SecretKey (legacy)
3. Legacy: WalletConnect (deprecated)

## Initialization Flow

```
index.js (entry point)
  ├── setupPhishingDetection()
  │     ├── phishingRefreshConfig() → fetch/cache MetaMask blocklist
  │     ├── chrome.alarms.create("vaultKeeperPhishingRefresh")
  │     └── chrome.webNavigation.onCommitted → check URL
  ├── setupDappTracking()
  │     └── chrome.webNavigation.onCompleted → match dApp registry
  ├── setupMessageHandlers()
  │     ├── chrome.runtime.onMessage x3
  │     └── chrome.tabs.onUpdated (badge clear)
  ├── setupNavigationHandlers()
  │     ├── chrome.tabs.onActivated
  │     ├── chrome.tabs.onUpdated
  │     ├── chrome.tabs.onRemoved
  │     ├── chrome.contextMenus
  │     ├── chrome.commands
  │     └── chrome.runtime.onInstalled
  └── initializeVaultSync()
        ├── startAutoSyncAlarm() → periodic sync
        └── chrome.alarms.onAlarm → pollCidAndSyncFromTab
```