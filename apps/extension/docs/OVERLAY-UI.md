# VaultKeepR Extension — Overlay Module

> **Obsolète (2026-10-11)** : ce document décrit le module `content-src/overlay/`, qui n'existe plus. Le runtime actuel est dans `content-src/overlays-v2/` et `content-src/overlay-actions.ts`. Source historique, pas une référence runtime.

## Overview

The overlay module (`apps/extension/content-src/overlay/` (absent du repo)) provides the in-page credential selection, save prompt, and auxiliary UI components injected by the content script. These overlays appear when the user interacts with a login, signup, or change-password form, or when the vault is locked.

All overlays share a common visual design (dark theme, minimalist card UI), a centralized positioning engine, and safety mechanisms for auto-dismissal.

---

## Module Diagram

```
overlay/
  shared.ts           DOM creation, positioning, resize tracking, hide
  listeners.ts        Global safety listeners, overlayState
  locale.ts           i18n (en/fr)
  cache.ts            Ephemeral vault entries cache

  login-overlay.ts    Main credential selection overlay (login)
  signup-overlay.ts   Signup detection overlay (generate / alias+password)
  change-password-overlay.ts  Change-password overlay (generate / fill current / fill from vault)

  card-overlay.ts     Credit card selection overlay
  identity-overlay.ts Identity selection overlay
  totp-overlay.ts     TOTP 2FA mini-overlay with countdown

  save-prompt.ts      "Save these credentials?" floater
  locked-overlay.ts   "Vault locked" floater
  phishing-alert.ts   Phishing detection notification banner
  tos-banner.ts       TOS/legal analysis banner (Phase C)
  toast.ts            Transient autosave toast notification
```

---

## File Reference

---

### `shared.ts`

Shared DOM utilities, geometry helpers, and overlay lifecycle management. This is the foundational module that every other overlay file depends on.

| Export | Signature | Description |
|---|---|---|
| `SAVE_PROMPT_ID` | `"vk-save-prompt"` | DOM ID for the save-prompt floater |
| `LOCKED_OVERLAY_ID` | `"vk-locked-overlay"` | DOM ID for the locked-overlay floater |
| `VK_TOAST_ID` | `"vk-autosave-toast"` | DOM ID for the autosave toast |
| `createOverlay()` | `() => HTMLElement` | Creates or returns the single overlay root `<div id="vault-keeper-overlay-root">`, injecting its inner HTML (card shell, styles, action buttons). Appends to `document.body`. Called by every `show*Overlay()` function. |
| `positionOverlayNear(el)` | `(el: HTMLElement \| null) => void` | Positions `#vk-overlay-card` relative to an anchor element (usually the focused form field). Uses `getBoundingClientRect` and tries four placements (below, above, right, left) to avoid overlapping the field. Clamps to viewport. |
| `restartOverlayEntranceAnimation()` | `() => void` | Re-triggers the `vk-overlay-animate` CSS animation on the card by toggling the class (used when repositioning an already-visible overlay). |
| `restartFloaterEntranceAnimation(el)` | `(el: HTMLElement \| null) => void` | Same pattern for floater-type elements (save prompt, locked overlay). |
| `startOverlayResizeTracking(anchor, onReposition)` | `(anchor: HTMLElement, onReposition: () => void) => () => void` | Attaches a `ResizeObserver` on the anchor and its parent, plus a `window.resize` listener. Calls `onReposition` on the next animation frame. Returns a cleanup function. |
| `stopOverlayResizeTracking()` | `() => void` | Disconnects the `ResizeObserver` and removes the `window.resize` listener. |
| `hideOverlay()` | `() => void` | Removes `vk-overlay-visible` from the root, stops resize tracking, clears the active login anchor. |
| `pendingCredentialSubmitForm` | (module-level, not exported) | Holds a reference to a form whose native submit was intercepted. |
| `clearPendingCredentialSubmit()` | `() => void` | Nullifies the stored form reference. |
| `resumeNativeFormSubmit(form?)` | `(form?: HTMLFormElement \| null) => void` | Resubmits the stored (or passed) form using `HTMLFormElement.prototype.submit.call()` to avoid re-triggering the interceptor. Guards against detached DOM elements. |

#### Geometry Helpers (module-private)

| Function | Description |
|---|---|
| `vkRectsOverlap(a, b)` | Returns `true` if two rects intersect. Used by `positionOverlayNear` to ensure the card does not cover the focused field. |
| `vkInflateRect(r, pad)` | Expands a rect by `pad` pixels on all sides. |

---

### `listeners.ts`

Global document-level safety listeners that manage overlay dismissal and the reactive overlay state.

| Export | Signature | Description |
|---|---|---|
| `overlayState` | `{ listenersAttached: boolean, openedAt: number }` | Shared mutable state tracking whether global listeners have been attached and when the overlay was last opened. |
| `VK_OVERLAY_SCROLL_CLOSE_GRACE_MS` | `550` | Grace period (ms) before scroll closes the overlay — prevents accidental dismissal from touch-scroll momentum. |
| `setupOverlayListeners()` | `() => void` | Attaches all overlay interaction listeners (idempotent). |

#### Listeners attached by `setupOverlayListeners()`

| Event | Target | Behavior |
|---|---|---|
| `mousedown` (capture) | `document` | Closes the overlay if the click target is outside `#vk-overlay-card`, outside inline triggers (`.vk-inline-trigger`, `.vk-inline-gen`), outside recognized login fields, and not inside a payment iframe (Stripe, Checkout, Braintree, Adyen). Also closes locked-overlay and save-prompt on outside clicks. |
| `click`, `mousedown`, `mouseup`, `pointerdown`, `pointerup` | `#vk-overlay-card` | All stopped from propagation to prevent the document `mousedown` listener from closing the overlay when interacting with it. |
| `click` (capture) | `#vault-keeper-overlay-root` | Delegated handler for action buttons: close (`#vk-overlay-close`), create alias (`#vk-overlay-alias`), generate password (`#vk-overlay-gen`), create credential (`#vk-overlay-create`), update credential (`#vk-overlay-update`). Each sends the appropriate `chrome.runtime.sendMessage`. |
| `scroll` (capture) | `window`, `document`, `documentElement`, `body` | Hides the overlay on scroll (with the grace period). Does not close if scroll event originates from within the overlay itself. |

#### Global auto-close listeners (attached once at module level)

| Mechanism | Period | Behavior |
|---|---|---|
| `keydown` (capture) on `document` | — | Escape key hides all overlays (main, locked, save, TOTP) and dismisses TOS banner. |
| `visibilitychange` on `document` | — | Hides all overlays when the tab becomes hidden. |
| `MutationObserver` on `documentElement` | — | Detects URL changes (SPA navigation). Hides all overlays and removes TOS banner. Applies a 6-second grace period for save prompt visibility. |
| `setInterval` (5s) | 5s | Polls `chrome.runtime?.id` to detect extension context invalidation. If invalid, removes all VaultKeepR DOM elements. |
| `setInterval` (5s) | 5s | Auto-closes main overlay after 30s, locked overlay after 15s, save prompt after 30s (with native form resume). |

---

### `locale.ts`

Inline i18n module for overlay UI strings. Supports English and French.

| Export | Type | Description |
|---|---|---|
| `_lang` | `string` | Current language code (`"en"` or `"fr"`). Defaults to `"en"`. |
| `_isFr` | `boolean` | Convenience boolean for French. |
| `OL` | `Record<string, string>` | Locale string map — all overlay text labels. |
| `_localeReady` | `Promise<void>` | Resolves once `chrome.storage.local` has been read for the stored locale preference. Modules that await this avoid language mismatch on first render. |

#### Key behaviours

- Reads `vaultkeeper_locale` from `chrome.storage.local` on load.
- Listens to `chrome.storage.onChanged` for live language changes (e.g. from the popup settings panel).
- Falls back to immediate resolution with `_lang = "en"` when `chrome.storage` is unavailable (unit tests).
- The `OL` map includes keys: `title`, `noName`, `emptyVault`, `noMatch`, `alias`, `aliasCreating`, `generate`, `create`, `update`, `saveTitle`, `saveBtn`, `saveGen`, `updateTitle`, `updateBtn`, `saveNewTitle`, `locked`, `lockedHint`, `close`, `error`, `aliasError`, `toastSaved`, `toastUpdated`, `changePassTitle`, `changePassGenerate`, `changePassCurrent`.

---

### `cache.ts`

In-memory LRU-like cache for vault entries to reduce repeated `GET_VAULT_ENTRIES` runtime messages.

| Export | Signature | Description |
|---|---|---|
| `getCachedEntries(cb)` | `(cb: (entries: any[], locked: boolean) => void) => void` | Returns cached entries synchronously if cache is warm and TTL (5s) has not expired. Otherwise sends `GET_VAULT_ENTRIES` to the background script, caches the result, and calls the callback. Caches a `locked` flag. Guards against invalidated extension context (`chrome.runtime?.id`). |
| `invalidateEntriesCache()` | `() => void` | Nullifies the cache. Called by the content script when the vault may have changed (e.g. after add/update/delete). |
| `prewarmEntriesCache(entries, locked)` | `(entries: any[], locked: boolean) => void` | Pre-populates the cache with known entries (used during content script initialization when entries are already available). |

#### Module-level state

- `_cachedEntries: any[] | null` — cached vault entry objects.
- `_cachedLocked: boolean` — cached vault lock state.
- `_cacheTime: number` — timestamp of last fetch.
- `ENTRIES_CACHE_TTL = 5000` — time-to-live in milliseconds.

---

### `login-overlay.ts`

The primary credential selection overlay. Triggered when the user focuses a login form field or a recognized login field in a multi-step login flow.

| Export | Signature | Description |
|---|---|---|
| `showOverlay(entries, pageUrl)` | `(entries: VaultEntryLike[], pageUrl: string) => void` | Builds and displays the credential list overlay anchored to the active login field. Filters entries by matching `pageUrl` via `findMatchingEntries`. Renders matching entries as clickable buttons that call `fillForm(username, password)`. If an entry has a `totpSecret`, also triggers the TOTP overlay after fill. For multi-page logins, stores the chosen username in `chrome.storage.session` (keyed by hostname) so it can be suggested on the next page. Shows/hides the "Alias", "Generate", "Create", and "Update" action buttons based on context. If the vault is empty or has no matches, shows a link to the VaultKeepR web app. |
| `onLoginFieldInteraction()` | `() => void` | Entry point called when the content script detects a login field interaction. Runs a synchronous phishing scan (`detectPhishing`). If phishing is detected, shows `phishingAlert` and blocks the overlay (unless the alert is in cooldown). Otherwise fetches cached entries and calls `showOverlay` or `showLockedOverlay` depending on vault state. Wraps the display in `vkMutate`. |

#### Key behaviors

- **Multi-step login support**: If no complete login form is found but the active anchor is a recognized login field (e.g. an email field on page 1 of a Google login), the overlay still opens. When a credential is selected, the username is stored to `chrome.storage.session` for the next page.
- **Already-known detection**: If `collectCredentials()` returns data that already matches a vault entry, the overlay is suppressed (avoids showing an "update" prompt for unchanged credentials).
- **Skip rebuild optimization**: If the overlay is already visible with the same set of matching entries (compared by `entry.id` or `username`), only repositioning occurs — no DOM rebuild.
- **Resize tracking**: After showing, a `ResizeObserver` tracks the anchor field for layout changes and repositions the overlay accordingly.
- **Triple-reposition**: Calls `positionOverlayNear` synchronously, then twice more via `requestAnimationFrame` to handle layout shifts after the overlay is rendered.

---

### `signup-overlay.ts`

Overlay shown when the content script detects a signup/registration form.

| Export | Signature | Description |
|---|---|---|
| `showSignupOverlay()` | `() => void` | Displays the signup overlay with two options: (1) "Generate a password" — fills all visible password fields with a generated 20-char password, (2) "Alias + password" — sends `CREATE_ALIAS_AND_ENTRY` to the background, then fills email fields with the alias and password fields with the generated password. The alias button is a premium feature; if the response contains a premium error, a 3-second "Premium required" message is shown. Triggers TOS analysis (non-blocking, 300ms delay). |

---

### `change-password-overlay.ts`

Overlay shown when the content script detects a "change password" scenario (usually a page with two or more password fields and no username field).

| Export | Signature | Description |
|---|---|---|
| `showChangePasswordOverlay()` | `() => void` | Displays three action sets: (1) "Generate new password" — fills ALL visible password fields, (2) "Fill current password" — fills the first password field with the current vault entry's password, (3) Vault entry list — shows matching credential entries that, when clicked, fill all password fields. Triggers TOS analysis (non-blocking, 300ms delay). |

---

### `card-overlay.ts`

Overlay for credit card autofill. Triggered when the content script detects a credit card form.

| Export | Signature | Description |
|---|---|---|
| `showCardOverlay(entries)` | `(entries: VaultEntryLike[]) => void` | Filters entries to those in the "Cards"/"Cartes" folder. Renders each with a brand SVG logo (Visa, Mastercard, Amex, Discover, or default). On click, sends `FILL_CARD` to the background and calls `fillCardForm` to fill the detected card fields. Shows an "Aucune carte enregistree" message when empty. |

#### Card brand SVG logos

Stored in the module-level `CARD_BRAND_SVGS` record (`visa`, `mastercard`, `amex`, `discover`, `default`). Selected by `getCardBrandSvg(brand)` which matches substring patterns.

---

### `identity-overlay.ts`

Overlay for identity/personal-info autofill. Triggered when the content script detects identity form fields.

| Export | Signature | Description |
|---|---|---|
| `showIdentityOverlay(entries)` | `(entries: VaultEntryLike[]) => void` | Filters entries to those in the "Identites"/"Identities"/"Identity" folder. On click, shows an "AI Analysis..." loading state, then calls `fillIdentityForm(idData)` (async). Parses identity data from `entry.notes` (JSON: `firstName`, `lastName`, `email`). |

---

### `totp-overlay.ts`

TOTP 2FA code mini-overlay. Appears after a credential is selected if that entry has a TOTP secret.

| Export | Signature | Description |
|---|---|---|
| `showTotpOverlay(code, remainingSeconds, periodSeconds?, _secret?, targetField?, entryId?)` | `(code: string, remainingSeconds: number, periodSeconds?: number, _secret?: string, targetField?: HTMLElement, entryId?: string) => void` | Creates or reuses `#vk-totp-mini` with a circular countdown timer (SVG arc), the current 6-digit code (displayed as "XXX XXX"), "Fill" and "Copy" buttons. Uses event delegation on `[data-vk-action]` for button clicks. Polls the background script every 1 second via `GET_TOTP_FOR_SITE` to get fresh codes (the secret never leaves the background). The countdown arc uses `stroke-dashoffset` transitions. |
| `hideTotpOverlay()` | `() => void` | Stops the polling interval and hides `#vk-totp-mini`. |

#### Module-level state

- `_totpInterval` — the 1s polling interval reference.
- `_totpCurrentCode` — the latest TOTP code (for fill/copy).
- `_totpCurrentEntryId` — the vault entry ID for the polling request.
- `_totpDelegationAttached` — flag ensuring event delegation is attached only once.
- `_totpTargetField` — the target input field to fill the code into.

---

### `save-prompt.ts`

The "Save these credentials?" floater that appears after a login form submission.

| Export | Signature | Description |
|---|---|---|
| `createSavePrompt()` | `() => HTMLElement` | Creates (or returns existing) `#vk-save-prompt` element with title, Save/Generate/Close buttons. Attaches click handlers for saving (sends `ADD_ENTRY` or `SAVE_ENTRY`), generating (fills password), and closing. |
| `positionSavePromptNear()` | `() => void` | Positions the save prompt at fixed top-right (16px, 16px). |
| `applySavePromptUi(el, kind)` | `(el: HTMLElement, kind: string) => void` | Updates the title and button labels based on `kind`: `"update"` shows "Update credentials?" / "Update" (hides "Generate"), otherwise shows "Save new credentials?" / "Save". |
| `showSavePrompt(kind?)` | `(kind?: string) => void` | Creates/positions/shows the save prompt with the given kind (`"add"` or `"update"`). Records `vkShownAt` timestamp for auto-close logic. |
| `hideSavePrompt()` | `() => void` | Hides `#vk-save-prompt` and clears `vkShownAt`. |

#### Save flow

1. User submits a login form.
2. `autosave-observer.ts` intercepts the submission and calls `showSavePrompt`.
3. On "Save": collects credentials from the form (or uses snapshot from `getPendingSaveData`), sends `ADD_ENTRY` (or `SAVE_ENTRY` for updates) to the background, dispatches `vk-save-done` event, shows a toast.
4. On "Generate": generates a 20-char password and fills the password field (user can then manually submit).
5. On "Close" or outside click (`listeners.ts`): hides prompt and resumes native form submission.

---

### `locked-overlay.ts`

Floater shown when the overlay is requested but the vault is locked.

| Export | Signature | Description |
|---|---|---|
| `createLockedOverlay()` | `() => HTMLElement` | Creates (or returns existing) `#vk-locked-overlay` with a lock icon, "Vault locked" title, explanatory text, and a close button. |
| `positionLockedOverlayNear()` | `() => void` | Positions the locked overlay at fixed top-right (16px, 16px). |
| `showLockedOverlay()` | `() => void` | Creates/positions/shows the locked overlay with entrance animation. |
| `hideLockedOverlay()` | `() => void` | Hides `#vk-locked-overlay`. |

---

### `phishing-alert.ts`

Notification banner for client-side phishing detection.

| Export | Signature | Description |
|---|---|---|
| `showPhishingAlert(reason)` | `(reason: string) => boolean` | Creates `#vk-phishing-alert-banner` with a security warning icon, the phishing reason, and a "Got it" / "Compris" dismiss button. Auto-dismisses after 12 seconds. Has a 5-second cooldown to prevent re-triggering immediately after dismissal. Returns `true` if the alert was shown, `false` if still in cooldown. |

#### Module-level state

- `phishingAlertShown` — whether the alert is currently displayed.
- `phishingAlertDismissedAt` — timestamp of last dismissal.
- `PHISHING_ALERT_COOLDOWN_MS = 5000` — minimum interval between alerts.

---

### `tos-banner.ts`

Terms of Service / Legal analysis banner (Phase C feature). Scans the page for links to legal pages and sends them to a Small Language Model (SLM) for automated analysis.

| Export | Signature | Description |
|---|---|---|
| `VK_TOS_BANNER_ID` | `"vk-tos-banner"` | DOM ID for the TOS analysis banner. |
| `triggerTosAnalysis()` | `() => void` | Main entry point. Scans all `<a>` tags on the page (via `querySelectorAllDeep` for shadow DOM support) against a comprehensive multilingual legal text pattern list (French, English, German, Spanish, Italian, Portuguese, Dutch) and URL slug list. If a legal link is found, sends `ASK_SLM_TOS_URL` to the background with the URL and detected language. On response, injects `injectTosBannerStyles()` and renders a banner showing: data-sharing risk and account-deletion difficulty. Auto-dismisses after 15 seconds. |
| `dismissTosBanner()` | `() => void` | Adds the `vk-tos-closing` CSS class (slide-out animation) and removes the element after 280ms. |

#### Legal link detection

Uses two complementary strategies:
1. **Text pattern matching** — checks the anchor's `textContent` against 100+ multilingual patterns (e.g. "terms of service", "cgu", "datenschutz", "aviso legal").
2. **URL slug matching** — parses the anchor's `href` pathname and checks against 40+ known slug patterns (e.g. `/privacy`, `/impressum`, `/terminos-y-condiciones`).

Injectors shadow DOM-aware styles only once (`_tosBannerInjected` flag).

---

### `toast.ts`

Transient notification toast for autosave success feedback.

| Export | Signature | Description |
|---|---|---|
| `showAutosaveToast(message)` | `(message: string) => void` | Creates or replaces `#vk-autosave-toast` with a success checkmark icon and the provided message. Uses `vk-toast-in` animation for entrance. Auto-removes after 3 seconds using `vk-toast-out` animation. Positioned at fixed top-right. |

---

## Interactive State Flow

```
User focuses a login field
  |
  onLoginFieldInteraction()        [login-overlay.ts]
  |-- detectPhishing(lang)
  |   |-- phishing? --> showPhishingAlert(reason)  [phishing-alert.ts]
  |   `-- safe or cooldown --> continue
  |
  getCachedEntries(cb)             [cache.ts]
  |-- chrome.runtime.sendMessage("GET_VAULT_ENTRIES")
  |
  |-- locked? --> showLockedOverlay()              [locked-overlay.ts]
  `-- unlocked?
      |
      showOverlay(entries, url)    [login-overlay.ts]
      |-- findMatchingEntries()
      |-- Build credential list
      |-- positionOverlayNear(anchor)              [shared.ts]
      |-- startOverlayResizeTracking()             [shared.ts]
      |
      User clicks a credential
      |-- fillForm(username, password)
      |-- if totpSecret --> showTotpOverlay()      [totp-overlay.ts]
      |-- hideOverlay()
      |
      User presses Escape / scrolls / tabs away
      |-- hideOverlay()                            [listeners.ts]
```

```
Form submission detected
  |
  showSavePrompt("add" | "update")  [save-prompt.ts]
  |-- "Save"       --> ADD_ENTRY / SAVE_ENTRY --> showAutosaveToast()
  |-- "Generate"   --> generatePassword() + simulateUserFill()
  |-- "Close" / outside click --> resumeNativeFormSubmit()
  |-- timeout (30s) --> resumeNativeFormSubmit()
```

---

## Security Considerations

- **No secrets in the overlay**: TOTP secrets never enter the content script; the overlay only receives ephemeral 6-digit codes from the background via `GET_TOTP_FOR_SITE`.
- **Sanitized HTML**: All dynamic text is rendered through `setHTML()` or `escapeHtml()` to prevent XSS injection.
- **Extension context guard**: All `chrome.runtime.sendMessage` calls are wrapped in `chrome.runtime?.id` checks or try/catch blocks to handle extension context invalidation.
- **Phishing pre-check**: `onLoginFieldInteraction()` runs a synchronous phishing heuristic scan before showing any overlay.
- **Auto-close intervals**: All overlays have hard timeouts (15s–30s) to prevent persistent UI.
- **Event capture**: Global listeners use capture phase to intercept events before page scripts.

---

## Dependencies Across Packages

| Import | Source Module |
|---|---|
| `escapeHtml`, `setHTML`, `sanitizeForChromeMessage`, `getActiveLoginAnchor`, `setActiveLoginAnchor`, `findMatchingEntries`, `getSiteName`, `VaultEntryLike`, `isVaultKeeperPage`, `credentialsAlreadyKnown`, `VAULT_APP_DEFAULT_URL`, `setJustFilledFromOverlay` | `../utils` |
| `fillForm`, `simulateUserFill` | `../fill-handler` |
| `fillCardForm` | `../card-detect` |
| `fillIdentityForm` | `../identity-fill` |
| `findLoginForm`, `collectCredentials`, `isTrulyVisible`, `enumerateLoginPairs`, `isLoginField`, `hasLoginForm`, `isLikelySearchOrFilterInput` | `../login-detect` |
| `generatePassword`, `addToGeneratedHistory` | `../password-gen` |
| `detectPhishing` | `../phishing-detect` |
| `querySelectorAllDeep` | `../dom-query` |
| `vkMutate` | `../vk-mutate` |
| `getPendingSaveData`, `setPendingSaveData` | `../autosave-observer` |