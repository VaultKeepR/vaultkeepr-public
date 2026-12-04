# VaultKeepR Extension — Content Script

## Overview

The content script (`content-src/main.ts`) is injected by the manifest into all HTTP/HTTPS pages (including iframes). It uses a **lazy-loading strategy** to minimize performance impact on non-login pages.

### Architecture

```
main.ts (entry point)
  ├── Phase 1 (all frames, immediate):
  │     ├── setupMessageListener() → lightweight Chrome message handler
  │     └── iframe field detection → focusin listener for card/login fields
  │
  ├── Phase 2 (top frame only, immediate):
  │     └── setupWebAuthnBridge() → postMessage bridge for passkeys
  │
  └── Phase 3 (top frame only, deferred):
        ├── ensureHeavyInit() → called on first login interaction or 5s timeout
        │     ├── initializeContentScript()
        │     │     ├── Per-form MutationObserver (200ms throttle, fix #11)
        │     │     ├── setupOverlayTriggers()
        │     │     ├── Inline UI triggers (password generator, credential buttons)
        │     │     ├── SPA navigation handler (pushState/replaceState/popstate)
        │     │     ├── Formless submit detection (P4)
        │     │     └── Vault pending ops bridge (postMessage with web app)
        │     ├── installFieldCapture()
        │     └── TOS scan scheduler (2s, 6s, on load)
        │
        └── Delegated from main.ts:
              ├── Phishing warning (showPhishingWarning)
              ├── Card overlay (showCardOverlay)
              ├── Locked overlay (showLockedOverlay)
              └── Iframe login field relay (SHOW_LOGIN_OVERLAY_FROM_IFRAME)
```

### Module Breakdown

| Module | Purpose |
|---|---|
| `main.ts` | Entry point, lazy-load orchestration, top-frame iframe overlays |
| `fill-handler.ts` | `simulateUserFill()` — React/Vue/Angular compatible form filling |
| `login-detect.ts` | Login form detection via heuristic scoring, regex dictionaries, SPA support |
| `overlay-ui.ts` | All overlay UIs (login, save prompt, locked, card, identity, TOTP, signup, change password) |
| `autosave-observer.ts` | MutationObserver, inline trigger injection, form submit interception, SPA bridge |
| `card-detect.ts` | Credit card field detection (autocomplete + keyword + heuristic) |
| `card-fill.ts` | Credit card form filling |
| `identity-detect.ts` | Identity field detection (name, address, phone, etc.) |
| `identity-fill.ts` | Identity form filling with confidence scoring |
| `password-gen.ts` | Password generation (re-exports from @vaultkeepr/core) |
| `totp-gen.ts` | TOTP code generation (re-exports from @vaultkeepr/core) |
| `phishing-detect.ts` | Client-side phishing heuristic engine (URL + content + technical analysis) |
| `phishing-warning.ts` | Full-screen glassmorphism phishing warning overlay (EN/FR i18n) |
| `webauthn-content.ts` | WebAuthn ISOLATED-world bridge — overlays + background communication |
| `webauthn-page-script.ts` | WebAuthn MAIN-world monkey-patch — `navigator.credentials.create/get()` interception |
| `dapp-registry.ts` | 100+ known dApps registry with types, chains, domains |
| `dom-query.ts` | Shadow DOM-aware `querySelectorAll`, `closestDeep`, deep mutation observer |
| `vk-mutate.ts` | Mutation suppression flag (prevents self-triggering) |
| `scoring-training.ts` | Field detection scoring validation harness with 100+ training samples |
| `utils.ts` | Shared utilities (URL matching, sanitization, HTML helpers, UI state) |
| `field-capture.ts` | Debug tool: `window.__vk_captureFields()` and `window.__vk_validateScoring()` |

---

## Lazy-Loading Strategy (E-1)

The content script avoids loading ~400KB of overlay/UI code on pages that never show a login form.

**Trigger conditions for heavy init:**
- User focuses a password/email/login field (`focusin` listener, capture phase)
- Background sends a message requiring UI (`FILL`, `COLLECT_CREDENTIALS`, `VK_PHISHING_WARNING`, etc.)
- Fallback: 5-second timeout after `DOMContentLoaded`

---

## Form Detection System

### Login Detection (`login-detect.ts`)

Multi-layered approach inspired by Bitwarden's detection engine:

1. **Static regex dictionary** — username patterns (`/user[-_]?name/i`, `/identifiant/i`), ignore patterns (search, OTP, newsletter, captcha, card fields)
2. **Autocomplete attribute** — strongest signal (`username`, `email`, `current-password`, `new-password`)
3. **Visibility check** — `isTrulyVisible()` (offset, computed style, bounding rect)
4. **Fuzzy scoring** — Levenshtein distance fallback for inexact label matches
5. **Label scraping** — associated label, label-top, label-left via DOM heuristics
6. **Form intent detection** — `detectFormIntent()` distinguishes login, signup, changePassword, checkout, unknown

### Card Field Detection (`card-detect.ts`)

1. Autocomplete (`cc-number`, `cc-exp`, `cc-csc`, `cc-name`)
2. Keyword hints (FR/EN)
3. Heuristic: text input with `maxLength` 13-19 + `inputmode="numeric"`
4. Anti-false-positive: exclude OTP, coupon, promo, phone fields

### Identity Field Detection (`identity-detect.ts`)

1. Autocomplete mapping (`given-name`, `family-name`, `street-address`, etc.)
2. Keyword hints per field type (FR/EN)
3. Confidence scoring with threshold (autocomplete=60, name/id exact=50, partial=25, placeholder=15, label=8, threshold=15)

---

## Form Fill Engine

### `simulateUserFill()` (fill-handler.ts)

Simulates natural user input for React/Vue/Angular compatibility:

1. Click + focus
2. Pre-insert keyboard events (keydown, keypress)
3. Native value setter via `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set` (bypasses controlled components)
4. Set attribute `value`
5. Post-insert keyboard events (keyup)
6. InputEvent (MUST be InputEvent, not Event, for React 16+)
7. Change event
8. Blur after 50ms
9. Sets `justFilledFromOverlay` flag to prevent overlay re-trigger (clears after 1500ms)

---

## Overlay UI System

All overlays are injected as DOM elements with inline styles (no external CSS dependencies). They use the VaultKeepR dark theme with `z-index: 2147483646-2147483647`.

### Overlay Types

| Overlay | Trigger | Function |
|---|---|---|
| **Login overlay** | Focus/password field | Shows matching credentials for the current site |
| **Save prompt** | Form submission / password gen | "Save these credentials?" with add/update variants |
| **Locked overlay** | Vault locked during interaction | "Vault locked — open extension" |
| **Card overlay** | Card field focus | Shows saved card entries |
| **Identity overlay** | Identity field focus | Shows saved identity entries |
| **TOTP overlay** | OTP/2FA field focus | Shows TOTP code with countdown timer |
| **Signup overlay** | Signup form detection | Offers alias creation + password generation |
| **Change password overlay** | Change password form detection | Offers password generation + fill |
| **Phishing warning** | Background phishing detection | Full-screen blocking overlay |
| **Passkey overlay** | WebAuthn interception | "Save in VaultKeepR" confirmation |

### Inline UI Triggers

The content script injects small VaultKeepR buttons into login/signup form fields:

- **Credential trigger** — VaultKeepR shield icon, shows saved credential count
- **Password generator** — lightning bolt icon (only on password fields without saved creds)
- **Signup/Change password variants** — UserPlus / Key icons with different overlay actions

Triggers are wrapped in a `vk-input-wrapper` div for layout. Injection uses `vkMutate()` to suppress the MutationObserver.

---

## WebAuthn Passkey System

### Architecture

```
MAIN world (page script)          ISOLATED world (content)         Background (service worker)
┌─────────────────────┐          ┌──────────────────────┐        ┌──────────────────────┐
│ navigator.credentials│  postMsg │ webauthn-content.ts  │  msg   │ messaging.js         │
│ .create() .get()     │────────►│                      │───────►│ PASSKEY_CREATE/GET  │
│ (monkey-patched)     │◄────────│ showPasskeyOverlay() │◄───────│ PASSKEY_CHECK_AVAIL │
└─────────────────────┘          └──────────────────────┘        └──────────────────────┘
```

### webauthn-page-script.ts (MAIN world)

- Injected at `document_start` with `"world": "MAIN"` (Chrome 111+)
- Monkey-patches `navigator.credentials.create()` and `get()`
- Only intercepts `publicKey` (WebAuthn) requests with ES256 (-7) algorithm
- Serializes WebAuthn options to base64url for postMessage
- 30-second timeout → falls back to native browser flow
- Uses `crypto.randomUUID()` for request IDs (security M-5)
- Origin-verified postMessage (specifies `window.location.origin`, not `*`)

### webauthn-content.ts (ISOLATED world)

- Listens for postMessage from page script on `vk-webauthn` channel
- Shows passkey confirmation overlays (save/auth/selector variants)
- Communicates with background via `chrome.runtime.sendMessage()`
- i18n support for passkey overlay text (EN/FR)

---

## Phishing Detection (Client-Side)

### phishing-detect.ts

In addition to the background blocklist, the content script runs a heuristic engine:

1. **URL analysis** — checks hostname for IP addresses, suspicious TLDs, brand impersonation (Levenshtein), encoded characters
2. **Content analysis** — scans page text for urgency keywords ("act now", "limited time"), reward keywords ("free bitcoin", "giveaway"), threat keywords ("suspended", "locked")
3. **Technical analysis** — checks form action URLs (cross-origin submission), password field existence, hidden inputs, iframe count

Returns a `PhishingSignal[]` array with types, weights, and details. Final score is weighted sum with bonus for multiple signals. Threshold-based detection.

---

## Autosave Observer

### `autosave-observer.ts`

**Form submission interception:**
- Hooks into `<form>` submit events
- Snapshots credentials at submit time (before SPA clears fields)
- Shows save prompt or resumes native form submission

**Formless submit detection (SPA):**
- After overlay fill, watches for password field clearing (P4 watchdog)
- Listens for URL changes after fill (SPA navigation)
- `beforeunload` event as last resort

**SPA navigation handler:**
- Monkey-patches `history.pushState` and `history.replaceState`
- Listens for `popstate` and `hashchange`
- Rescans DOM after SPA route changes

**Vault bridge (postMessage with web app):**
- `setupVaultPendingOpsBridge()` — origin-verified postMessage for pending ops
- `setupVaultDecryptDecryptBridge()` — origin-verified postMessage for decrypted vault data

---

## Shadow DOM Support

### `dom-query.ts`

Provides deep DOM traversal utilities:

- `querySelectorAllDeep(selector, root)` — traverses into open Shadow DOM roots
- `closestDeep(el, selector)` — crosses shadow DOM boundaries
- `getRootNode(el)` — returns owning document or shadow root
- `observeDeep(root, callback)` — MutationObserver that watches for new shadow roots

Used by form detection to find fields inside web components (Shopify, Salesforce, Angular Material).