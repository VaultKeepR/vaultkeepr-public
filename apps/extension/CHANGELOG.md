# Changelog

> **Note (2026-10-11)** : ce fichier n'est plus mis à jour. L'historique qui fait foi est le `CHANGELOG.md` à la racine du repo.

All notable changes to the VaultKeepR extension are documented here. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Versions follow the extension's `package.json` version. The content script
detection pipeline was the focus of the **2.0.0** series.

## [1.8.10] - 2026-09-30

### Fixed

- **The save-prompt disappeared before you could click Save/Not** — three
  stacked causes. (1) The auth-like POST hook (fetch/XHR interception that
  decides "the user just logged in") patched `window.fetch` in the ISOLATED
  content world, which never sees the page's own network calls: real AJAX
  logins were undetected and the prompt only opened during `beforeunload`,
  dying with the page. The hook now lives in the MAIN-world page script and
  signals over the existing bridge. (2) The pending-save handoff to the next
  page relied on a message that is unreliable while the page unloads; the
  content script now writes `chrome.storage.session` directly (the
  background opens the session-storage access level to content scripts).
  The prompt now opens at submit, stays clickable, and re-offers on the
  next page. (3) Fixed-position field icons were clamped to the viewport,
  so once their field scrolled out they stayed floating mid-screen; the
  clamp is gone — icons follow their field off-screen.
- **Keystrokes silently dropped on credential fields** — the first login
  focus triggered heavy init, and the legacy trigger wrapper moved the
  focused input into a wrapper div, dropping focus mid-typing (also ate
  programmatic fill). The wrapper now restores focus and the caret.
- **A red "2"-style counter appeared next to fields** — the legacy inline
  trigger rendered the matched-credentials count as a red number next to
  the field (the user rejected the numbers outright); it is hidden at every
  render path. The toolbar badge and tooltip are clean too.

### Changed

- **Intent detection is form-anchored** — page-level signals (title, URL,
  headings) previously outvoted what the form itself says. A login form
  hosted on a signup page (Gandi), a signup form containing a "Log in"
  link, `autocomplete=current-password` (always login), a strong signup
  submit verb (Zoho's "S'inscrire maintenant"), and the anti-password-manager
  `new-password` trick on a /login page (Proton) are now each classified by
  the form's own evidence. GitHub's "Go to file" combobox is no longer a
  username field. Scale-eval 89% on atomic labels (form-corpus 90.9%);
  audited misses are label errors, not detector errors.

## [1.8.8] - 2026-09-28

### Fixed

- **Passkeys: "Save in VaultKeepR" and sign-in never reached the vault** —
  the August security hardening (P0-SEC-04) classified
  `PASSKEY_CREATE/GET/USE` as sensitive and rejected every message from
  content scripts, but the WebAuthn bridge *is* a content script: the
  save/sign-in prompt appeared, the browser spinner spun, then every site
  fell back to the native flow. CREATE/GET/USE are now carved out (like the
  autosave/TOS types) behind the same sender-tab origin backstop, and the
  handlers re-validate the rpId against the sender origin.
  `PASSKEY_DELETE` stays popup-only. `PASSKEY_USE` also gained the missing
  rpId↔origin check.
- **Passkey prompt buttons were click-dead and the prompt "hung"** — the
  vanilla passkey overlays are mounted inside the isolated shadow host
  (`pointer-events: none` for click passthrough) but never re-enabled
  pointer events, so clicking "Save in VaultKeepR" / "Use browser
  instead" did nothing and clicks fell through to the page; the bridge
  then sat on its 30 s timeout before the native fallback. Both overlay
  roots now set `pointer-events: auto`.
- **Passkey entries were silently stripped at persistence** —
  `applyPendingOpsToEntries` rebuilt entries with a login-only field
  whitelist, dropping `type/rpId/credentialId/privateKeyHex`, so a created
  passkey could never be found again at sign-in. Pending-op replays now
  preserve the full credential payload.

## [1.8.5] - 2026-09-08

### Fixed

- **Identity and PRF password persist across reloads** — identity
  (owner + smart-account address) is now persisted at every PRF unlock
  path, and the prf-encrypted password blob is written to
  `chrome.storage.local` on enrollment and successful decrypts, so the
  popup recovers identity after service-worker restarts and browser
  restarts. The passwordless PRF fallback only accepts a `prfKey` when
  it is cryptographically validated (prf-only mode marker, persisted
  owner match, offline smart-account address match, or backup decrypt);
  stale identity keys are cleared when an unlock completes without a
  password, so a wrongly derived address is never displayed.

### Changed

- Phishing blocklist refreshed (97,500+ entries, MetaMask
  eth-phishing-detect data, bundled at build time — no runtime fetch).

## [1.8.4] - 2026-08-31

### Fixed

- **Firefox data-collection declaration corrected** — 1.8.3 declared
  `data_collection_permissions: required: ["none"]`, which is accurate for the
  core vault but silent on the opt-in flows that do transmit user data: the
  email breach scan sends addresses to leakcheck.io (consent dialog, disclosed
  by name), the TOS analyzer fetches the public pages it summarizes, and
  enterprise SSO join verifies emails via app.vaultkeepr.xyz. A manual AMO
  review reconciled the declaration with these flows and disabled the listing
  under the "Deceptive or misleading" clause of the Acceptable Use policy.
  1.8.4 keeps `required: ["none"]` (the vault itself collects nothing) and
  declares `optional: ["personallyIdentifyingInfo", "websiteActivity",
  "websiteContent"]`, matching MDN semantics (optional = user can opt to
  provide). Chrome build is unaffected; the store disclosure
  (`STORE_LISTING.md`) was rewritten in the same pass.
- Version bumped to **1.8.4** for the resubmission after appeal
  (see `docs/amo-appeal-dc519a4a.md`).

## [1.8.3] - 2026-08-31

### Fixed

- **Demo mode hidden from production builds** — the landing-screen demo
  button is now gated behind `NODE_ENV !== "production"` (removed from
  prod bundle at compile time), the background `CREATE_DEMO_VAULT`
  handler is gated behind a new `__DEMO__` esbuild define (false in
  prod), and `background-src/demo-vault.js` is swapped for an empty
  stub via an esbuild onResolve plugin in prod builds, so demo
  credentials no longer ship in `background.js`. Dev builds
  (`STATIC_BG`/`CORE_ONLY_BG` untouched, `npm run build` without
  `PROD_PACKAGE=1`) keep the demo fully functional.
- **Chrome manifest cleaned** — removed duplicate
  `declarativeNetRequest` permission and the stray
  `browser_specific_settings.gecko` block (Firefox uses its own
  `manifest.firefox.json`); CWS validation warning resolved.
- **Favicon tests aligned to the MV3 `_favicon` API** —
  `getFaviconUrl` has served size=32 (HiDPI) via
  `chrome-extension://<id>/_favicon/` since the MV3 migration; the two
  stale `size=16` assertions (`tests/popup/entries.test.ts`,
  `popup-src/src/lib/entries.test.ts`) now expect 32.
- **`@vaultkeepr/legacy` test suite repaired** — the package declared
  `@noble/curves ^1.2.0` (hoisted at the repo root) while its sources
  use the v2 deep-import specifiers (`@noble/curves/secp256k1.js`,
  matching `@vaultkeepr/core` which nests curves 2.3.0). Bumped
  legacy to `^2.3.0` so `packages/legacy/node_modules/@noble/curves`
  resolves; unblocked `SettingsView.test.tsx` collection in the
  extension.
- **AMO source archive hygiene** — `scripts/package.js` now excludes
  `tmp/`, `.turbo/`, the stray `apps/` nested copy,
  `popup-src/node_modules/` and `popup-src/.env*` from
  `vaultkeepr-extension-source.zip`, so local environment files can
  never leak into the Mozilla review archive.
- **`build.js` now prints a loud warning on non-`PROD_PACKAGE` builds**
  reminding that release zips must go through `scripts/package.js`
  (dev builds ship `NODE_ENV=development` and the debug-page-inject
  content script).

### Changed

- Version bumped to **1.8.3** (extension `package.json`, both
  manifests).

## [Unreleased]

### Changed

- **IPFS upload debounce aligned to 5s on all platforms** — the
  extension (`scheduleIpfsUpload`) and the mobile apps
  (`IpfsAutosave.tsx`) now use the same 5000ms debounce window so
  rapid successive saves coalesce into a single IPFS upload
  regardless of which surface the user is on. Previously the
  extension was at 8s and mobile at 1.5s, which meant a burst of 5
  saves on mobile would burn 5 uploads while the same edit on
  extension collapsed to 1 — asymmetric network usage for the same
  user action. Aligned to 5s as a middle ground. New debounce test
  in `tests/background/save-pipeline.test.ts` locks the value in for
  the extension; the matching `DEBOUNCE_MS = 5000` constants in
  `apps/ios/src/sync/IpfsAutosave.tsx:37` and
  `apps/android/src/sync/IpfsAutosave.tsx:37` are a manual cross-
  repo check (no shared test infra between the Expo apps and the
  extension monorepo).
- **Android: added `expo-local-authentication: ~15.0.2`** — was
  missing from `apps/android/package.json` even though
  `apps/android/src/components/lock/LockUnlock.tsx:107` and
  `apps/android/src/screens/NfcSetupScreen.tsx:34` do
  `await import("expo-local-authentication")` with a "skip if
  module unavailable" comment. The dynamic-import paths
  (NFC fallback, PostSyncBiometric probe) were silently no-op'ing
  on Android. The OS-level Keychain biometric prompt was still
  working (the main unlock path), but the explicit Face ID / Touch
  ID probes were broken. Version matches the iOS app exactly so
  the two mobile apps stay in lock-step.

### Fixed

- **Vault entries disappearing after save + refresh for users with
  passkey biometric unlock (PRF cache was stale)** — when the user
  unlocks with a passkey/fingerprint (`PASSKEY_PRF_UNLOCK`), the unlock
  flow checks three sources in order: `chrome.storage.session` (wiped
  on SW restart), then `chrome.storage.local.vaultKeeperPrfCachedEntries`
  (the PRF cache, persisted), then a local-backup decrypt. The PRF
  cache was previously only written when the passkey was first
  enrolled or when the local backup was decrypted during unlock — so
  the snapshot froze at that point, and any "save + SW restart +
  unlock with biometric" cycle silently rolled the user back to the
  pre-save entry list, losing the new entry. The save handlers
  (`saveEntryToVault`, `updateOrDeleteEntry`) now also refresh
  `vaultKeeperPrfCachedEntries` on every write. The encrypted master
  password blob (`vaultKeeperPrfCachedPassword`) is intentionally left
  alone — re-encrypting it requires the prfKey, which is only
  available during the unlock flow itself. As long as the master
  password hasn't changed, the existing encrypted blob still
  decrypts correctly with the user's prfKey. 2 new regression
  tests in `tests/background/save-pipeline.test.ts`.

- **Shamir recovery (`RECOVER_FRAGMENTED`) and one-shot backup import
  (`RESTORE_FROM_BACKUP`) left the PRF cache stale** — same root
  cause as above: the PRF cache was only refreshed on save/unlock,
  not on the recovery / import paths. After a Shamir recovery on a
  device that previously had a passkey enrolled, the next biometric
  unlock would silently roll back to the pre-recovery entries. Both
  handlers now call `updatePrfCacheEntries(entries)` so the PRF
  cache is consistent with the recovered/restored vault. The
  `vkAutoRestoreAttempted` flag is also cleared, so a subsequent SW
  restart can re-run the auto-restore if the session gets wiped
  before the user re-unlocks.

- **Vault entries still disappearing after save + refresh (UNLOCK_FROM_IPFS
  ignored the local backup)** — the previous fix wrote the encrypted
  local backup immediately on save, but the main unlock flow
  (`UNLOCK_FROM_IPFS`) only fetched the vault from IPFS, which is
  uploaded asynchronously and can lag a freshly-saved entry by several
  seconds (or fail silently on transient network errors). The result
  was: save → local backup on disk → SW restart → unlock via
  `UNLOCK_FROM_IPFS` → IPFS vault returned the OLD pre-save version
  → user sees their entry gone even though the local backup was
  right there. The new unlock flow decrypts the local backup and
  compares its `exportedAt` against the IPFS vault's `updatedAt`:
  if the local backup is newer (or the IPFS fetch fails entirely
  and the local backup exists), the unlock transparently recovers
  the latest entries from the local backup. The local backup is
  intentionally NOT removed after this kind of recovery (unlike
  `RESTORE_FROM_BACKUP`) — it stays as a safety net for the next
  SW restart. Diagnostic logs (`[VK-bg-save]`, `[VK-bg-backup]`,
  `[VK-bg-restore]`, `[VK-bg-get]`, `[VK-bg-unlock]`) added to
  trace the full flow in the browser console.

- **Vault entries still disappearing after save + refresh (chrome.alarms
  was not enough)** — the previous fix used a `chrome.alarms(0.5min)`
  callback to flush the encrypted backup, but that callback reads from
  `chrome.storage.session` which is also wiped on an MV3 service-worker
  restart. Net effect: a save followed by a refresh within ~30s still
  lost the entry. The current fix writes the encrypted vault blob to
  `chrome.storage.local` **immediately** in `saveEntryToVault` and
  `updateOrDeleteEntry` (awaited, before `sendResponse`). The local
  blob is on disk by the time the save handler returns, so even a
  synchronous "save + reload extension" cycle preserves the entry.
  The `chrome.alarms` callback remains as a redundant safety net for
  any code path that bypasses the in-handler write. 1 new regression
  test in `tests/background/save-pipeline.test.ts` (SW-kill
  simulation) plus updates to the existing "after the debounce" tests
  to assert the immediate-write contract.

- **Save prompt vanishing before the user can click Save** — the
  autosave-observer form-submit listener was letting the form navigate
  to its `action` URL (or letting the SPA's own submit handler run)
  before the user had a chance to interact with the save prompt
  floater. Restored the V1 interception pattern: the submit is now
  `preventDefault`'d in capture phase, the form element is passed to
  the SavePrompt, and the prompt replays the native submit
  (`HTMLFormElement.prototype.submit.call(form)`) when the user is
  done — so the credentials actually get sent. Detached forms (after
  SPA nav) are silently skipped. 5 new tests in
  `content-src/overlays-v2/overlays/save-prompt/index.test.tsx`.

### Changed

- **Renamed legacy monolith `background-src.js` →
  `background-src.deprecated.js`** and added a deprecation header. The
  modular entry `background-src/index.js` has been the active service
  worker for a while; the monolith is now kept only as a last-resort
  fallback (no code changes are made there). `build.js` still
  references the new name in the unlikely event the modular entry is
  removed.

## [2.0.0] — 2026-07-07

### Major: V3 detection pipeline

The detection pipeline was completely rewritten in TypeScript with a
declarative rules engine, per-form mutation observer, multi-form tracking,
hardened iframe picker, and in-memory FP/FN telemetry. The training-set
accuracy is now **100% (73/73)**, up from the Phase 0 baseline of 84.9%
(62/73).

**Stats**: 1 206 unit tests, 9 new E2E specs, 0 regression on the 67
pre-existing test files. Build is green.

### Added

#### Detection pipeline (Phase 1–3)

- **Fathom rules engine** (`content-src/v3/detection/fathom.ts`,
  `rules.ts`) — declarative ruleset, scoring, tie-breaking, and
  `minWinnerScore` weak-signal rejection. 40+ rules across 6 intents
  (login, signup, changePassword, checkout, identity, unknown).
- **`predict(ctx)` API** with confidence score (0–100) and tie-priority
  `unknown > login > signup > changePassword > checkout > identity`.
- **`extractContext` enrichment** (`Fix #7`): labels, fieldset/legend,
  h4–h6, hasCaptcha, hasTotp, OAuth_RE (25+ providers), REMEMBER_ME_RE
  (10 languages), loginByCaptchaAndPassword weight 5, cssEscape polyfill.
- **Per-form MutationObserver** (`Fix #11`,
  `content-src/v3/detection/per-form-mutation-observer.ts`) — 1 top-level
  observer (filtered `<form>`) + N per-form observers
  (WATCHED_ATTRIBUTES: type/name/id/autocomplete/placeholder/aria-label/
  disabled/hidden/value). Per-form debounce 200ms (`PER_FORM_DEBOUNCE_MS`).
  Auto-disconnect on form removal. Cleanup on `pagehide`. 19 unit tests.
- **Multi-form page support** (`Fix #17`,
  `content-src/active-pair.ts`) — module-level singleton store for the
  active `LoginPair` and `HTMLFormElement`. API: `getActivePair`,
  `getActiveForm`, `setActivePair`, `setActiveForm`,
  `onActivePairChange`, `onActiveFormChange`, `getFormOfElement`,
  `setActivePairFromAnchor`. **Split semantics**: `setActivePair(null)`
  clears only the pair (the form is preserved — multi-step case).
  18 unit tests.
- **`findLoginPairForAnchor` 3-tier fallback** (`Fix #17`): (1) pair
  containing the anchor, (2) pair of the active form, (3) legacy
  `findLoginForm()` (`pairs[0]`).
- **Iframe anchor picker** (`Fix #15`,
  `content-src/iframe-anchor-picker.ts`) — 4-priority cascade
  (frameUrl, SSO whitelist, URL path-anchored login pattern,
  name/title+size+NOT blacklist). `isHardRejected` pre-filter on 50+
  ad/analytics/chat/cookie-consent/video/social/captcha hosts. 47 unit
  tests.
- **Honeypot detection** (`Fix #13`,
  `content-src/v3/detection/honeypot.ts`) — tabindex=-1 + 3 signals,
  `autocomplete=off` + suspicious name, off-screen positioning (inline
  AND computed style), `pointer-events: none`. 14 unit tests.
- **TOTP detector** (`Fix #14`, `content-src/totp-detector.ts`) — 30+
  site whitelist, hasTotpPlaceholder, multilingual vocab, removed
  EXCLUDED_KEYWORDS "tel" (was matching real TOTP). 16 unit tests.
- **Card context gate** (`Fix #9`, `content-src/card-detect.ts`) —
  `hasCardContext` (cc-* autocomplete, payment iframes 16 hosts,
  payment-form class, 2+ other card-shape fields, visible text).
  Iframe hostname bug fixed (`new URL(src).hostname`). 24 unit tests.
- **Non-login context** (`Fix #16`) — scopes: form/section/dialog/main,
  `NON_LOGIN_CONTEXT_RE` 50+ keywords, magic-link rejection (regex
  fix: `magic[\s_-]?link`, `apply\s?for`), login signal override. 6
  unit tests.
- **Visibility check** (`Fix #1`,
  `content-src/v3/detection/visibility.ts`) — `isLoginFieldVisible`
  walks ancestors for `display:none`, `visibility:hidden`,
  `pointer-events:none`, `opacity:0`, sub-pixel positioning,
  out-of-viewport. 9 callsites migrated. 16 unit + 2 integration tests.
- **Form signal typing** (`Fix #6`,
  `content-src/form-context.ts`) — `SignalIntent` typed
  (login|signup|checkout|changePassword|identity|neutral),
  `KEYWORD_TABLE` declarative, 7 callsites typed. 8 unit tests.
- **Submit button ground truth** (`Fix #2`,
  `content-src/login-detect.ts`) — `submitButtonSays()` with 4
  precedence buckets (signup > changePassword > checkout > login),
  15 languages, structural > submit > Fathom > legacy. 11 unit tests.
- **Multi-step login context** (`Fix #4`,
  `content-src/login-detect.ts`) — `findMultiStepLoginFields` with 3
  structural guards (2+ passwords, 2+ signup/identity, strong login
  context) + 3 fallbacks (form-level, field-level, page-level body).
  6 unit tests.
- **Form intent pipeline** (`Fix #10`,
  `content-src/login-detect.ts`) — `detectFormIntent` refactored to
  8 named helpers + `??` pipeline (10 lines instead of 140). Helpers
  exported: `isCardField`, `matchesChangePasswordContext`,
  `isRegisterField`, `hasCcAutocomplete`, `getVisibleFields`. 10
  unit tests.
- **Confidence scoring** (`Fix #12`,
  `content-src/scoring-engine.ts`) — `OVERLAY_CONFIDENCE_THRESHOLDS
  = { open: 60, log: 30 }`, `decideOverlayAction(confidence)`,
  `recordConfidenceSuppression(score, bucket)`. 8 unit + 7
  integration tests.

#### Ignore patterns (Phase 0 + Phase 1)

- **`FormRegexDictionary.ignore`** (`Fix #5`) — 27 new regex
  (IBAN/BIC/SWIFT/SIRET/VAT/recipient/URL/slug/gift card/account
  delete/magic-link). 33 unit tests.

#### Telemetry (Phase 0b + Phase 3)

- **Detection telemetry** (`content-src/v3/detection/telemetry.ts`) —
  12 in-memory counters (per-intent pairsDetected, per-kind
  overlaysOpened, overlaysSuppressed for FN analysis,
  overlaysOpenedWithDoubt for FP analysis, fathomPredictions,
  confidence distribution, save prompt interactions, **Fix #9/#13/
  #14/#15/#17 detector-specific hit counters**). FNV-1a hostname hash
  for de-identified telemetry. DevTools hook at
  `window.__vk_detection_stats`. **No-cost in-memory**; background
  flush is opt-in via `chrome.storage` flag.
- **V3 debug surface** (`content-src/v3/detection/debug-hook.ts`) —
  `window.__vk_v3.{fathomPredict, getActivePair, getActiveForm,
  telemetry, pickedIframe}` for E2E tests and DevTools inspection.

#### Dev tooling (Phase 4)

- **`scripts/capture-top-sites.mjs`** (`Fix #8a`) — captures
  **71 sites across 13 categories** (tech, bigtech, ecommerce-global,
  ecommerce-fr, banking-fr, admin-fr, healthcare, streaming, gaming,
  crypto, education, change-pw, signup). Features: Shadow DOM
  recursion, same-origin iframe support, retry with exponential
  backoff (1s/2s/4s × 3 attempts), `--dry-run` mode, dual output
  (.mjs + .json), per-category stats, env vars
  (`CAPTURE_RETRY`, `CAPTURE_NAV_TIMEOUT`, `CAPTURE_WAIT_AFTER_LOAD`).
- **`scripts/analyze-captured-data.mjs`** (`Fix #8a`) — analyzes
  captured data, identifies TODO entries by site, honeypot
  candidates, autocomplete issues, recurring patterns, and suggests
  per-site rules (with `hasExistingRule` check). Supports legacy
  `.mjs` format.
- **`scripts/README.md`** (`Fix #8a`) — workflow documentation
  (capture → analyze → classify → add rules → validate).
- **`scripts/captured-analysis.md`** — generated report (when
  `--write` is passed to the analyzer).

#### E2E (Phase 5)

- **`tests/e2e/v3-detection.spec.mjs`** — 9 E2E specs covering the
  V3 detection pipeline: standard login, Fathom rejection of search
  form, change-password form, multi-form (Fix #17), card context
  (Fix #9), honeypot preservation (Fix #13), TOTP field
  (Fix #14), iframe anchor picker (Fix #15), Shadow DOM forms.

### Changed

- **`autosave-observer.ts`** — `installMutationObserver` rewritten
  to use the per-form observer (Fix #11). `scheduleOverlayOnLoginField`
  now calls `setActivePairFromAnchor(el, findLoginPairForAnchor)` and
  scopes `detectFormIntent` to the active form (Fix #17).
- **`main.ts`** — `onFirstLoginFocus` now calls
  `setActivePairFromAnchor(t, findLoginPairForAnchor)` and scopes
  `detectFormIntent` to the active form (Fix #17). Iframe pick
  result is recorded in `window.__vk_lastPickedIframe` for the V3
  debug hook.
- **`overlays-v2/shims/legacy.ts`** — `showOverlay(confidence: number
  = 100)` returns `OverlayDecision | void`. Legacy call paths with
  no confidence argument default to 100 (preserves behavior).
- **`scoring-engine.ts`** — added `OVERLAY_CONFIDENCE_THRESHOLDS`
  and `decideOverlayAction(confidence)`. `computeConfidence` still
  used by legacy paths; new paths use `decideOverlayAction`.
- **`fathom.ts`** — `predict(ctx, opts?)` accepts `minWinnerScore`
  option (default 4). `TIE_PRIORITY` added (unknown=-1 wins ties).
  New rules: 10 unknown (gift-card, job, contact, newsletter, etc.),
  3 new signup (`signupByOpenAccountUrl`, `signupByOpenHeading`,
  `signupBy2faSetup`), 2 new login (`loginByTotp`,
  `loginByCaptchaAndPassword`).
- **`extractContext`** — `hasCaptcha`, `hasTotp` added to
  `FathomContext`. `attrs` includes associated labels. `headings`
  includes h4–h6. OAuth_RE extended (25+ providers),
  REMEMBER_ME_RE multi-langue (10 langues).
- **Manifest validation** — `validateBundledManifest()` is called
  at startup and warnings are logged. Catches security regressions
  (e.g. accidentally adding `<all_urls>` to permissions).

### Fixed

- **Magic-link regex** (`Fix #16`) — `magic[\s_-]?link` and
  `apply\s?for` instead of bare keywords. Magic-link reject now
  prioritised even when "Sign in" is present.
- **Iframe hostname bug** (`Fix #9`) — `new URL(src).hostname`
  instead of `src.split("/")` to handle path components correctly.
- **TOTP `tel` keyword** (`Fix #14`) — `EXCLUDED_KEYWORDS` "tel"
  removed; it was matching `inputmode="tel"` on real TOTP fields.
- **Visibility check `offsetParent`** — removed (redundant and
  unreliable in jsdom).
- **V1 leftover cleanup** — `cleanupStaleVaultKeepRDom` runs
  immediately on script init, removing `vault-keeper-overlay-root`,
  `vk-save-prompt`, and any leftover `vk-root-*` / `vk-control-*`
  custom elements from previous injections or SPA routes.
- **V3 host always mounted on script load** — previously lazy
  (5s timer or first focusin), now immediate. The V3 host is
  always present; Fathom gates overlay OPENS, not host creation.

### Performance

- **Per-form observer** — replaces 1 body-wide MutationObserver
  with 1 top-level + N per-form observers. Busy forms no longer
  trigger re-runs on quiet forms.
- **Per-form debounce 200ms** — independent throttling per form.
- **Fathom `withMaxExecutionTime`** — hard cap on ruleset
  evaluation per page. Prevents runaway scans on very large pages.

### Removed

- **Lazy V3 mount** — replaced by immediate mount. The cost is one
  `createRoot()` + an empty tree; the V3 host is always ready.

### Internal

- **TypeScript strict** — all new modules written in TS strict
  mode, no `any` (except where DOM types require it).
- **Telemetry counters ON by default** — no-cost in-memory;
  background flush is opt-in for a future v2 release.

### Migration notes

No breaking changes for end users. For contributors:

- **Public API changes** (low risk):
  - `setActivePair(null)` now only clears the pair, not the form
    (Fix #17). Use `setActiveForm(null)` to clear both.
  - `showOverlay(confidence: number = 100)` now accepts a confidence
    argument. Default 100 preserves legacy behavior.
- **New API**:
  - `getActivePair`, `getActiveForm`, `setActivePair`, `setActiveForm`,
    `onActivePairChange`, `onActiveFormChange`, `getFormOfElement`,
    `setActivePairFromAnchor` from `content-src/active-pair.ts`.
  - `pickIframeAnchor({ iframes, frameUrl })` from
    `content-src/iframe-anchor-picker.ts`.
  - `createPerFormMutationObserver` from
    `content-src/v3/detection/per-form-mutation-observer.ts`.
- **DevTools hooks**: `window.__vk_detection_stats` (existing),
  `window.__vk_v3` (new).

## [1.7.0] — 2026-06-15

### Added

- **V2 overlay React migration** — V1 DOM-based overlays
  (`vault-keeper-overlay-root`, `vk-save-prompt`) migrated to a
  React tree mounted in a Shadow DOM root (`vk-root-*` with
  `[data-vk-isolated-host]`). Removes global style pollution,
  enables CSS-in-JS, and isolates overlays from page styles.
- **Phishing warning** (`content-src/phishing-detect.ts`,
  `phishing-warning.ts`) — client-side heuristic engine + full-screen
  glassmorphism overlay (EN/FR i18n). URL, content, and technical
  analysis with weighted signals.
- **WebAuthn passkey bridge** (`webauthn-page-script.ts`,
  `webauthn-content.ts`) — MAIN-world monkey-patch of
  `navigator.credentials.create/get()` with origin-verified
  postMessage to the ISOLATED world. ES256 (-7) algorithm only.
  30-second timeout, falls back to native browser flow.
- **TOS legal analysis banner** (`content-src/overlays-v2/overlays/
  tos-banner`) — scans for legal links in 7 languages, sends to
  Small Language Model (SLM) for risk analysis.
- **TOTP mini-overlay** — circular countdown arc (SVG
  `stroke-dashoffset`), 1-second polling, "Fill" + "Copy" actions.

### Changed

- **Overlay positioning** — `positionOverlayNear` uses 4 placements
  (below, above, right, left) with viewport clamping.
- **Auto-close intervals** — main overlay 30s, locked 15s, save
  prompt 30s. Scroll grace 550ms (`VK_OVERLAY_SCROLL_CLOSE_GRACE_MS`).

### Fixed

- **Simulate user fill** — native value setter via `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set` for React/Vue/Angular compatibility. InputEvent (not Event) for React 16+. 1500ms `justFilledFromOverlay` flag to prevent re-trigger.
- **Extension context invalidation** — `chrome.runtime?.id` guard
  on all `sendMessage` calls. 5s polling interval removes all
  VaultKeepR DOM elements when context is invalidated.
- **V1 leftover cleanup** — `cleanupStaleVaultKeepRDom` runs
  immediately on script init.

## [1.6.6] — 2026-05-30

### Fixed

- Critical bug in WebAuthn passkey flow on Firefox.
- Save prompt not appearing on Stripe iframes.
- Manifest validation false-positive on `https://*/*` patterns.

## [1.6.5] — 2026-05-15

### Added

- Localized overlays for French (`vaultkeeper_locale` chrome.storage).

## [1.6.0] — 2026-05-01

### Added

- Initial public release.
- Login, card, identity, TOTP, signup, change-password overlays.
- Save prompt with "Save" / "Generate" / "Close" actions.
- Phishing client-side detection.
- Cross-origin iframe relay (`iframe-detector.ts`,
  `iframe-messenger.ts`).
- TOTP polling with mini-overlay.
- Per-site website rules (`content-src/v3/detection/
  website-rules.json`).
- WebAuthn passkey save flow.

[2.0.0]: #200--2026-07-07
[1.7.0]: #170--2026-06-15
[1.6.6]: #166--2026-05-30
[1.6.5]: #165--2026-05-15
[1.6.0]: #160--2026-05-01
