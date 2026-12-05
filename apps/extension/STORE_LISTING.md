# Chrome Web Store Listing: VaultKeepR

## Name (45 chars max)
- Option A (recommended, keyworded): `VaultKeepR: Password Manager & 2FA`
- Option B (brand only): `VaultKeepR`

## Short Description (132 chars max)

**EN:** Decentralized local-first password manager: 2FA, passkeys, no account, no email. Encrypted IPFS sync. Zero-knowledge.

**FR:** Gestionnaire de mots de passe décentralisé local-first : 2FA, passkeys, sans compte ni e-mail. Sync IPFS chiffrée. Zero-knowledge.

## Detailed Description
Full copy-paste blocks (EN + FR) live in [`STORE_DESCRIPTION.md`](./STORE_DESCRIPTION.md). They carry the store SEO keywords (password manager, 2FA, TOTP, passkey, autofill, coffre-fort chiffré) in natural density only.

## Category
Productivity

## Language
English + French (localized listing)

## Privacy Practices

### Single Purpose Description
VaultKeepR is a password manager that securely stores and autofills credentials, using wallet-based authentication and IPFS for decentralized encrypted backup.

### Permissions Justification

| Permission | Justification |
|-----------|---------------|
| `storage` | Store encrypted vault data, user preferences, and session state locally in the browser |
| `activeTab` | Detect login forms on the current page to offer autofill and credential saving |
| `tabs` | Read the URL of the active tab to match saved credentials for the current site |
| `scripting` | Inject the content script to detect login forms and fill credentials on web pages |
| `notifications` | Notify the user of successful IPFS sync, vault backup status |
| `alarms` | Schedule periodic tasks like session timeout checks and sync reminders |
| `contextMenus` | Provide right-click "Autofill" and "Generate password" options on input fields for quick access |
| `webNavigation` | Detect SPA URL changes (pushState/replaceState/popstate) so the content script can re-evaluate the page for login forms after client-side route changes |
| `favicon` | Display the favicon (site icon) of each saved credential as a visual identifier in the password list. Uses the built-in MV3 `_favicon/` API served by the browser itself, a local on-device service. It performs no network request, loads from Chrome's local favicon cache only, and never transmits the user's IP, browsing history, or vault data to any server |
| `declarativeNetRequest` | Dynamically block pages and subresources on known phishing domains. When the bundled/phishing blocklist (or a fetch from the on-device phishing config) identifies the current site as a phishing domain, the extension adds a temporary local block rule via `chrome.declarativeNetRequest.updateDynamicRules` so the malicious page and its scripts/images/websockets fail to load before the user can enter any credential. It is used for blocking only (no static rules modify user traffic); block rules are scoped to flagged domains, applied locally in the browser, and never export browsing history or IP data. |
| `offscreen` | Run a long-lived sandboxed document for the SLM-based TOS summarization model (Chrome MV3 requirement: service workers cannot host the WebAssembly inference runtime) |

### Host Permissions Justification

| Host | Justification |
|------|---------------|
| `https://app.vaultkeepr.xyz/*` | Communicate with the VaultKeepR web app for vault sync operations |
| `https://ipfs.vaultkeepr.xyz/*` | Fetch and store encrypted vault data on the IPFS gateway |
| `https://api.pwnedpasswords.com/*` | Check passwords against the Have I Been Pwned Pwned Passwords API (k-anonymity, no full hash sent) |
| `https://haveibeenpwned.com/*` | Breach scanner: user-initiated email lookup against the Have I Been Pwned breach database |
| `https://leakcheck.io/*` | Breach scanner: user-initiated email breach lookup (secondary source) |
| `https://mainnet.base.org/*` | Public Base mainnet RPC for the on-chain CID registry (read-only) |
| `https://api.etherscan.io/*` | Read transaction data for the on-chain vault CID registry (recovery verification, read-only) |
| `https://api.pimlico.io/*` | Smart-account (ERC-4337) RPC used by the fragmented vault recovery flow |
| `https://*/*` | **(1) Terms-of-Service / Privacy-Policy analyzer**: the SLM-based TOS summarizer in the background fetches the TOS/privacy URLs that the user is currently viewing (e.g. `https://www.ovhcloud.com/fr/terms-and-conditions/privacy-policy/`) to extract and summarize their text. The user's current page domain is detected by the content script, candidate URLs are passed to the background, and the first fetch that succeeds is summarized locally by the in-extension SLM (no server roundtrip). Without `https://*/*` + `https://*` in the CSP, the fetch is refused and the TOS summary fails. **(2) Phishing blocklist refresh**: the background refreshes the public phishing domain blocklist (multi-source). **(3) Generic read-only `fetch` for content security analysis**: the content script forwards analyzed page metadata to the background for the dApp registry and phishing heuristics; this read-only cross-origin lookup is needed to classify the user's current site. |
| `http://*/*` | Same as above for the small set of legacy TOS/privacy URLs that are still served over plain HTTP. Used for the TOS analysis path only; no data is transmitted, the request is GET-only and the response is summarized locally. |

### Content Scripts Justification

`content_scripts` is registered on `https://*/*` and `http://*/*` because the
extension is a **password manager + Terms-of-Service analyzer**: it must
detect login forms and offer autofill on every site the user visits, and
it must read the current page's TOS/privacy link candidates to send to
the background TOS summarizer. This is the standard, accepted pattern
for password managers (1Password, Bitwarden, Dashlane, LastPass all do
the same). The content script never reads, exfiltrates, or transmits
page content to any external server: it only matches login-form fields
locally and requests matching credentials from the background service
worker via `chrome.runtime.sendMessage` on a user gesture.

### Data Usage Disclosure
- **Personally identifiable information**: Email addresses are transmitted in exactly two user-initiated cases, each consent-gated in the UI: (1) breach scans, where the addresses are sent to leakcheck.io (third-party service, disclosed by name in the consent dialog before the first scan); (2) enterprise SSO join, where the verified work email comes from the VaultKeepR backend (app.vaultkeepr.xyz) after cap verification. Never sold, never used for ads
- **Health information**: Not collected
- **Financial information**: Encrypted locally, never transmitted in plain text
- **Authentication information**: Encrypted locally, never transmitted in plain text
- **Personal communications**: Not collected
- **Location**: Not collected
- **Web history**: The extension reads the current tab URL solely to match saved credentials. Visited-dApp domain names are stored locally (device-key encrypted) and never transmitted. URLs are never sold or shared
- **User activity**: Not collected
- **Website content**: The extension reads login form fields solely for autofill. Page content is never transmitted to any server; the Terms-of-Service analyzer fetches the public TOS/privacy pages themselves and summarizes them on-device

### Data Handling
- All credential data is encrypted using Argon2id + XChaCha20-Poly1305 before any storage or transmission
- Breach checks: password checks send only a k-anonymous hash prefix to api.pwnedpasswords.com (the password itself never leaves the device); email checks send the full address to leakcheck.io and require explicit user consent before the first scan
- No analytics SDK, no telemetry, no ads are bundled. Strings referencing trackers (fathom, mixpanel, amplitude, plausible) are detection lists used by the on-device TOS analyzer, not integrations
- Encrypted data may be synced to IPFS (a decentralized storage network) at the user's explicit request
- No data is sold to third parties
- No data is used for purposes unrelated to the extension's core functionality
- No data is used for creditworthiness or lending purposes

## Third-Party Libraries

VaultKeepR builds on the following open-source libraries (licenses preserved and shipped with the extension):

| Library | Purpose | License |
|---------|---------|---------|
| `@noble/ciphers` / `@noble/hashes` / `@noble/curves` | Cryptography (XChaCha20-Poly1305, Argon2id, SHA, ECDSA) | MIT |
| `@automerge/automerge` | Collaborative CRDT document merge | MIT |
| `@mozilla/readability` | Terms-of-service page text extraction | Apache-2.0 |
| `ethers` / `viem` | Ethereum / smart-account interactions | MIT |
| `@zxcvbn-ts` | Password strength estimation | MIT |
| `tldts` | Domain parsing (phishing detection) | MIT |
| `MetaMask eth-phishing-detect` | Phishing domain blocklist source (refreshed at release time only; never fetched at runtime) | MIT |

Full notices are generated at build time into `THIRD_PARTY_NOTICES.txt`.

