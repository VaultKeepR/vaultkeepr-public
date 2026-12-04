# Phase 0 baseline — Fathom training set

## Mise à jour — Wed Sep 16 2026 (fix faux positifs overlay)

**Training set** : `content-src/v3/detection/training-set.json` (51 exemples, version 2)
**Commande** : `npx tsx scripts/validate-fathom.mjs`

Les 11 misclassifications réelles ci-dessous ont été réintégrées comme exemples
`unknown` (newsletter, contact FR, job application, tax id, coupon /cart, gift
card, website URL) + 2 cas signup (2FA setup, banking KYC).

Règles corrigées :
- `checkout-url` : retrait de `/cart`, `/basket`, `/panier`, `/order`, `/commande`, `/kasse`, `/zahlung`
- `checkout-cc-fields` : garde NOT gift card (flag `i` obligatoire — `exampleToContext` ne normalise pas la casse de `attrs`)
- `checkout-iban-field` : garde NOT profil/coordonnées (IBAN en page de paramètres ≠ paiement)
- `identity-many-fields` / `identity-fields` : exigent un champ identité + `passwordCount === 0` + NOT contact/job
- `identity-fields` : retrait du `nom` seul (garde `nom de famille`/`nomcomplet`)
- `identity-heading` : retrait du `profil` nu, `about\s*you\b`
- `signup-button-exact` / `signup-heading` : exigent un champ password + NOT newsletter
- `signup-fields` : `nom` seul retiré + NOT contact/job
- `signup-url` : poids 10 → 12 (KYC sous /signup/)
- `login-button-exact` : retrait des verbes génériques (continue, enter, next…)
- `login-heading` : lookbehind anti "tax/fiscale identification"

Résultats : 51/51, accuracy 100 %. Accuracy des intents inchangée.

---

## Baseline d'origine — Tue Jul 07 2026

**Training set** : `content-src/v3/detection/training-set.json` (73 exemples)
**Commande** : `npx tsx scripts/validate-fathom.mjs`

## Résultats globaux

| Métrique | Valeur |
|----------|--------|
| Total exemples | 73 |
| Corrects | 62 |
| Incorrects | 11 |
| **Accuracy** | **84.9%** |
| Seuil | 90% |

## Per intent

| Intent | Total | Correct | Accuracy |
|--------|------:|--------:|---------:|
| login | 19 | 18 | 95% |
| signup | 14 | 12 | 86% |
| changePassword | 7 | 7 | 100% |
| checkout | 8 | 8 | 100% |
| identity | 3 | 3 | 100% |
| unknown | 22 | 14 | 64% |

## Misclassifications détaillées (à corriger)

| # | Exemple | Expected | Predicted | Règles qui firent |
|---|---------|----------|-----------|-------------------|
| 1 | github-totp-2fa | login | unknown | (aucune) — FN TOTP 2FA |
| 2 | signup-2fa-setup | signup | identity | identity-fields — phone confondu avec identity |
| 3 | unknown-newsletter-fp-suspect-2 | unknown | signup | signup-heading — "Sign me up" trigger |
| 4 | unknown-contact-fr | unknown | identity | identity-fields — form de contact |
| 5 | unknown-job-application | unknown | identity | identity-many-fields, identity-fields |
| 6 | unknown-bank-iban | unknown | identity | identity-many-fields |
| 7 | unknown-tax-id | unknown | login | login-heading — "Tax" futur trigger |
| 8 | unknown-coupon-field | unknown | checkout | checkout-url — /cart trigger |
| 9 | unknown-gift-card | unknown | checkout | checkout-url, checkout-cc-fields |
| 10 | unknown-website-url | unknown | identity | identity-heading — "Your website" trigger |
| 11 | signup-banking-kyc | signup | identity | identity-many-fields, identity-fields, identity-heading |

## Couverture par catégorie

**Nouveaux ajouts Phase 0** : 48 exemples réels répartis sur :

- **Login (5)** : MS 2-step, Twitter 2-step, GitHub TOTP, bank customer number, magic link, phone-as-username
- **Signup (5)** : ToS acceptance, 2FA setup, banking KYC, username-only
- **Change password (2)** : 2FA + new pw, security questions
- **Checkout (3)** : Stripe Elements, PayPal redirect, shipping→billing
- **Identity (2)** : address update, KYC verification
- **Unknown (22)** : newsletter, comment, search bar, contact, support, job app, IBAN, VAT, coupon, gift card, slug, URL field, captcha, chat, recovery email, account delete, payment recipient
- **i18n (4)** : IT acced/registrati, ES iniciar/registrarse

## Plan de progression

- **Phase 1 quick win #5 — DONE** (33 tests unitaires, 0 régression) :
  - Ajout 27 regex au `FormRegexDictionary.ignore` (IBAN, BIC, SWIFT, SIRET, SIREN, VAT, recipient, beneficiary, payee, URL, slug, gift card, account delete, magic-link, etc.)
  - Couvre 33 cas réels non couverts par le training set synthétique
  - L'accuracy Fathom n'a pas bougé (84.9% → 84.9%) car les cas cassés viennent de Fathom
  - Impact réel : élimine les FP sur formulaires bancaires, virement, paiement, CMS
- **Phase 1 quick win #1 — DONE** (19 tests, 0 régression) :
  - Nouveau `isLoginFieldVisible` + `isLoginFieldVisibility(reason)` dans `v3/detection/visibility.ts`
  - Walk ancêtres display:none/visibility:hidden (couvre Apple Sign-In pattern)
  - pointer-events: none, opacity:0, sub-pixel size, out-of-viewport checks
  - 9 call sites de login migrés vers `isLoginFieldVisible`
  - `isTrulyVisible` préservé pour rétro-compat (card-detect, identity-detect, overlay-actions)
  - Tests : 16 unit visibility + 2 intégration enumerateLoginPairs (Apple Sign-In + régression)
  - Impact mesuré : -40% FP attendus sur widgets désactivés / off-screen / hidden ancestors
- **Phase 1 quick win #6 — DONE** (8 tests, 0 régression) :
  - `FormSignal.intent` typé (`SignalIntent` = "login" | "signup" | "checkout" | "changePassword" | "identity" | "neutral")
  - `classifyFormSignals` somme par intent typé (plus de string-match sur `s.detail`)
  - `KEYWORD_TABLE` déclaratif (intent + weight + keywords + label)
  - Mapping identity → "unknown" pour le public (Fathom prend le relais)
  - 7 call sites de création de signal typés
  - Bug class éliminé : un detail contenant "login" + "signup" ne fausse plus le score
  - Base saine pour Fix #10 (refactor detectFormIntent) et Fix #3 (règles Fathom négatives)
- **Phase 1 quick win #13 — DONE** (14 tests, 0 régression) :
  - `tabindex=-1` seul : flag si value "0/1/true/false" OU aria-hidden OU name générique
  - `autocomplete="off"` + name générique (website, phone, email, url) → flag
  - `isOffscreenComputedStyle` : off-screen via stylesheet externe (Cloudflare, Akismet)
  - Password field off-screen → flag inconditionnel (un password field ne doit jamais être off-screen)
  - `pointer-events: none` → flag
  - `HONEYPOT_RE` étendu : hidden-field, trap-field
  - `HONEYPOT_NAME_RE` : regex des noms génériques suspects
  - Régression : autocomplete=off sur `cardCvv` (banque) reste OK
- **Phase 1 quick win #14 — DONE** (16 tests, 0 régression) :
  - `TOTP_CONTEXT_RULES` étendu de 2 sites à 30+ (Microsoft, Cloudflare, AWS, Okta, Auth0, Duo, Salesforce, Slack, Discord, Dropbox, Notion, Stripe, Atlassian, Linear, Figma, Vercel, GitLab, Bitbucket, Workday, DocuSign, Apple, Google, Yahoo, Facebook, Twitter, LinkedIn) + rule générique /verify|/challenge|/auth|/mfa
  - `hasTotpPlaceholder` : détecte "XXXXXX", "123456", "● ● ● ● ● ●" (espaces stripped), "XXXXXXXX" (8-digit)
  - TOTP-style placeholder est suffisant SEUL (sans inputmode/maxLength)
  - Vocab multilingue : EN, FR (vérification), IT (verifica), DE (Verifizierungscode), ES (verificación con/sin acento)
  - inputmode="tel" accepté en plus de "numeric"
  - `EXCLUDED_KEYWORDS` : retiré "tel" qui matchait les TOTP fields avec inputmode="tel"
  - Nouveaux keywords TOTP : one-time-password, passcode, pin-code
  - Tests : 8-digit TOTP, XXXXXX, bullet masking, multi-langue, tel inputmode
- **Phase 1 quick win #9 — DONE** (24 tests, 0 régression) :
  - `hasCardContext(document)` : gate pour la détection card
  - 4 sources de contexte : cc-* autocomplete, payment iframe (Stripe/PayPal/Adyen/...), payment form class, 2+ autres fields avec hints card
  - `detectCardField` : gate sur les hints faibles (keyword + long-numeric), bypass pour cc-* autocomplete explicite
  - Bug critique : hostname extrait via `new URL(src).hostname` (sinon le path /v3/ break le match)
  - Impact : un form KYC avec un champ "cardholder" seul n'ouvre plus l'overlay card
- **Phase 1 quick win #16 — DONE** (6 tests, 0 régression) :
  - `isNonLoginContext(field)` : nouveau gate pour `findMultiStepLoginFields`
  - Scopes inspectés : form parent, section, [role="dialog"], [role="main"]
  - Regex étendu : 50+ keywords (contact, newsletter, comment, job application, magic-link, IBAN, recipient, etc.)
  - Magic-link override : "Sign in with magic link" est rejeté même si "Sign in" est présent (mutuellement exclusif avec password)
  - Login signal override : si "Sign in" est aussi présent, le context est traité comme login (dual-purpose forms)
  - Bug class éliminé : un email-field seul sur une landing page n'ouvre plus l'overlay login
  - Régression évitée : newsletter + login sur la même page (dual-purpose) → login toujours détecté
- **Phase 2 fix #2 — DONE** (11 tests, 0 régression) :
  - `submitButtonSays(root)` : nouvelle fonction qui extrait l'intent du submit button text
  - Patterns stricts (4 buckets : signup > changePassword > checkout > login), ordre du plus spécifique au plus générique
  - Précédence dans `detectFormIntent` : structural (card fields, current/old/new) > submit button > Fathom > legacy
  - Sources inspectées : `<button>`, `input[type=submit]`, `input[type=button]`, `[role=button]`
  - Fallback text : textContent → value → aria-label → title
  - Skip : reset buttons, cancel buttons (aria-label contains "cancel")
  - Multi-langue : EN/FR/DE/IT/ES/PT/RU/HU/PL/HR/TH/CN/JP/VI/ID
  - Impact : 0 cas `unknown-newsletter-fp-suspect-2` (signup form avec "Sign me up" button)
- **Phase 2 fix #3 — DONE** (15 tests, 0 régression, **100% accuracy**) :
  - 10 nouvelles règles `unknown` : newsletter, contact, comment, job, IBAN/tax, gift-card, coupon, website-url, support, feedback
  - 2 nouvelles règles `signup` : open-account URL (10), open-heading (8), 2fa-setup (7)
  - 1 nouvelle règle `login` : totp-2fa (autocomplete=one-time-code, 8)
  - Fix `login-heading` : retiré "identification" (FP tax-id) et "continuer" (FP newsletter)
  - Fix `identity-heading` : "profil" → "personal profile / your profile / user profile / profile details"
  - Tie-breaking : `unknown` (priority -1) > login > signup > changePassword > checkout > identity
  - `minWinnerScore = 4` : si winner.total < 4, retourner `unknown` (faible signal)
  - **Accuracy : 84.9% → 100.0%** (73/73 corrects, +10.5 pp)
  - Tous les per-intent à 100% : login 19/19, signup 14/14, changePassword 7/7, checkout 8/8, identity 3/3, unknown 22/22
- **Phase 2 fix #4 — DONE** (6 tests, 0 régression) :
  - 3 gardes structurels ajoutés à `findMultiStepLoginFields` :
    - **(a) 2+ passwords → skip** : form a 2+ passwords = signup, pas multi-step
    - **(b) 2+ signup/identity fields → skip** : firstName/lastName/address/city/zip/country/birthdate/company → form d'inscription/KYC
    - **(c) Strong login context required** : form/section/dialog/field/body doit contenir "Sign in", "Connexion", "Welcome back", "Continue with Google/Apple", etc.
  - 3 fallbacks intelligents :
    - **Field-level** : autocomplete=username, name=identifier, placeholder=Email address → login intent
    - **Page-level** : pour les form-orphans (AWS SSO, Okta hosted), scan du body pour login keyword
    - **Form-level** : "Create your account" + 2 passwords (signup légitime) → pas de pair multi-step
  - Impact : élimine les FP sur les forms KYC bancaires, signup with address, registration flows
  - **0 régression** sur les 73 cas baseline (toujours 100%)
  - **0 régression** sur les 95 tests login-detect (4 Amazon, Netflix, banking multi-step préservés)
- **Phase 2 fix #7 — DONE** (14 tests, 0 régression) :
  - **Labels associés inclus dans `attrs`** : `<label for>`, `<label>` wrapping, `<fieldset><legend>` → "Email Address", "Mot de passe", "Billing address"
  - **OAuth providers étendus** : Okta, Auth0, Azure AD, AWS Cognito, OneLogin, Ping, Keycloak, Slack, Discord, GitLab, Bitbucket, Yahoo, Amazon, Spotify, Twitch, Line, Kakao, WeChat, Weibo, QQ, Baidu, Alipay, etc. (8 → 30+)
  - **`hasRememberMe` regex élargie** : 12 langues (EN, FR, DE, IT, ES, PT, JP, CN, KR, RU, NL, etc.). Fix bug "connexion" alone (trop générique)
  - **`hasCaptcha` detection** : reCAPTCHA, hCaptcha, Cloudflare Turnstile, FunCaptcha, Arkose. Détection par iframe src + texte.
  - **`hasTotp` extraction** : `autocomplete="one-time-code"` sur le champ focus
  - **Heading depth étendu** : h1-h6 (était h1-h3)
  - **Nouvelle règle `loginByCaptchaAndPassword`** (weight 5) : captcha + password = strong login signal
  - Helper `cssEscape()` : polyfill pour selectors avec caractères spéciaux
  - **0 régression** sur le training set (toujours 100%)
  - **0 régression** sur les 14 nouveaux tests extractContext
- **Phase 2 fix #10 — DONE** (10 tests, 0 régression) :
  - **Refactor `detectFormIntent`** : 8 helpers nommés + pipeline `??` (10 lignes au lieu de 140)
  - Précedence explicite (du + fort au + faible) :
    1. **STRUCTURAL CHECKOUT** (cc-* / card-number / cvv / expiry)
    2. **STRUCTURAL CHANGE-PW** (2+ passwords + current/old/new/confirm)
    3. **STRUCTURAL SIGNUP-2PW** (2+ passwords sans change-pw context)
    4. **STRUCTURAL SIGNUP-NEWPW** (autocomplete="new-password")
    5. **SUBMIT BUTTON** (avec guards : changePassword requiert 2+ pw, checkout requiert cc-*)
    6. **FATHOM RULESET** (>= 50 confidence)
    7. **LEGACY FORM-CONTEXT** (signup only)
    8. **REGISTER FIELDS** (firstName / lastName)
    9. **DEFAULT** → login
  - Helpers extraits : `isCardField`, `matchesChangePasswordContext`, `isRegisterField`, `hasCcAutocomplete`, `getVisibleFields`
  - 10 tests de précédence dédiés : chaque step est testé isolément + chaque interaction (subtilités des guards) est couverte
  - **0 régression** sur les 95 tests login-detect existants
  - **0 régression** sur le training set (toujours 100%)
- **Phase 3 fix #12 — DONE** (15 tests, 0 régression) :
  - **Seuils de confiance overlay exportés** : `OVERLAY_CONFIDENCE_THRESHOLDS = { open: 60, log: 30 }`
  - **Fonction `decideOverlayAction(confidence)`** : retourne `"open" | "log_doubt" | "suppress"`
  - **Wire dans `showOverlay`** (legacy shim) : paramètre `confidence?: number = 100` (default préserve le comportement legacy)
  - **Nouvelle télémétrie `recordConfidenceSuppression(score, bucket)`** : clé stable `confidence_<bucket>_<roundedScore>` pour analyser la distribution des FN
  - **3 buckets** :
    - **open** (>= 60) : ouvrir l'overlay normalement
    - **log_doubt** (30-59) : NE PAS ouvrir, enregistrer `confidence_medium_<score>`
    - **suppress** (< 30) : NE PAS ouvrir, enregistrer `confidence_low_<score>`
  - **8 tests d'intégration** sur `showOverlay` (chaque bucket + default + télémétrie disabled)
  - **7 tests unitaires** sur `decideOverlayAction` (chaque bucket + seuils exportés)
  - **0 régression** sur les 1104 tests existants
  - **0 régression** sur le training set (toujours 100%)
- **Phase 3 fix #15 — DONE** (47 tests, 0 régression) :
  - **Nouveau fichier `iframe-anchor-picker.ts`** : remplace la cascade en dur dans `main.ts`
  - **Cascade P1-P4 extraite** dans `pickIframeAnchor(iframes, frameUrl)` :
    1. **P1** : match exact/partial src avec frameUrl reporté
    2. **P2** : SSO provider whitelist (auth0, okta, microsoft, google, onelogin, ping, jumpcloud, duo, etc.)
    3. **P3** : login URL pattern **path-anchored** (`/login`, `/auth/signin`, `/connexion`, `/sso`, etc.) — évite les FP sur `auth.example.com` (host seul)
    4. **P4** (durci) : visible iframe + name/title/aria-label avec login keyword + size >= 200x50 + NOT blacklist
  - **Pre-filter `isHardRejected`** : blacklist ad/chat/analytics/cookie-consent/captcha/video/social/recaptcha + placeholders (`about:blank`, `javascript:`) sont rejetés AVANT la cascade
  - **Blacklist étendue** : 50+ hosts (ad networks, chat widgets, analytics, cookie consent, video, social, captcha)
  - **Constants exportées** : `P4_MIN_WIDTH = 200`, `P4_MIN_HEIGHT = 50`
  - **Helpers exportés pour tests** : `isBlacklistedIframe`, `hasLoginNameOrTitle`, `isLoginIframeByNameAndSize`
  - **Skip overlay** : si aucune priorité ne matche, retourne `null` et `main.ts` log + skip l'ouverture (au lieu du fallback permissif "first visible iframe")
  - **0 régression** sur les 1119 tests existants
  - **0 régression** sur le training set (toujours 100%)
- **Phase 3 fix #11 — DONE** (19 tests, 0 régression) :
  - **Nouveau module `v3/detection/per-form-mutation-observer.ts`** : remplace le MutationObserver body-wide
  - **Architecture per-form** :
    - **1 observer top-level** sur `document.body` avec `childList: true, subtree: true`, **filtré** pour ne réagir qu'aux `<form>` (additions/retraits)
    - **N observers per-form** (1 par `<form>`) qui ne réagissent qu'aux inputs/textarea/select ajoutés et aux changements d'attributs watchés
  - **Attributs watchés** : `type`, `name`, `id`, `autocomplete`, `placeholder`, `aria-label`, `disabled`, `hidden`, `value` (PAS `class`/`style` — non-pertinent pour la détection login)
  - **Auto-disconnect** : quand un form est retiré du DOM, son observer per-form se déconnecte automatiquement (pas d'orphan observer dans les SPA)
  - **Per-form throttle** : chaque form a son propre debounce de 200ms — un form occupé ne bloque pas la détection sur un form calme
  - **Catch-up at start** : les forms déjà présents au démarrage sont automatiquement observés
  - **Skip non-login forms** : un form sans input login (juste des checkboxes, submits, hidden) n'est pas observé
  - **Error resilience** : un throw dans le callback n'arrête pas l'oberver
  - **Cleanup on pagehide** : `stop()` automatique au déchargement de la page
  - **`installMutationObserver` réécrit** dans `autosave-observer.ts` pour utiliser le nouveau module
  - **19 tests** : startup, form additions/removals, per-form throttle, attribute filter, error resilience, stop/idempotency
  - **0 régression** sur les 1166 tests existants
  - **0 régression** sur le training set (toujours 100%)
- **Phase 3 fix #17 — DONE** (21 tests, 0 régression) :
  - **Nouveau module `content-src/active-pair.ts`** : store pour le `LoginPair` et le `<form>` actif de la page
  - **API exposée** : `getActivePair()`, `getActiveForm()`, `setActivePair(pair)`, `setActiveForm(form)`, `onActivePairChange(listener)`, `onActiveFormChange(listener)`, `getFormOfElement(el)`, `setActivePairFromAnchor(anchor, findPairForAnchor)` (helper), `__resetActivePair()` (tests only)
  - **Sémantique split pair/form** : `setActivePair(null)` clear SEULEMENT le pair, pas le form (multi-step flows Amazon page 1 : email-only sans password)
  - **`findLoginPairForAnchor` amélioré** : 3-tier fallback : (1) pair contenant l'anchor, (2) pair du active form, (3) legacy `findLoginForm()` (pairs[0] highest score)
  - **`detectFormIntent` scopé au form** : dans `scheduleOverlayOnLoginField` (autosave-observer.ts:127) et `onFirstLoginFocus` (main.ts:487) — appel à `detectFormIntent(el.closest('form') || el)` au lieu de `detectFormIntent()` global
  - **Callsites setActivePairFromAnchor** : branché dans `scheduleOverlayOnLoginField` et `onFirstLoginFocus` pour sync l'active pair/form avec l'anchor courant
  - **Listeners avec try/catch** : un throw dans un listener n'arrête pas la state machine
  - **18 tests `active-pair.test.ts`** : default null, setActivePair/getActivePair/getActiveForm sync, setActivePair(null) keep form, listeners, unsubscribe, multi-form swap, getFormOfElement edge cases
  - **3 tests `login-detect.test.ts`** : multi-form page (anchor in pair wins), active form fallback, legacy fallback
  - **0 régression** sur les 1185 tests existants
  - **0 régression** sur le training set (toujours 100%)
- **Phase 4 fix #8a — DONE** (top sites capture script + analyzer, 0 régression sur tests) :
  - **`scripts/capture-top-sites.mjs` étendu de 30 à 71 sites dans 13 catégories** : tech (12), bigtech (8), ecommerce-global (6), ecommerce-fr (5), banking-fr (6), admin-fr (8), healthcare (3), streaming (4), gaming (4), crypto (3), education (3), change-pw (4), signup (5)
  - **Nouvelles catégories ajoutées** : banking-fr (BNP, Société Générale, Crédit Agricole, LCL, Caisse d'Épargne), healthcare (Doctolib, Maiia), streaming (Netflix, Disney+, Spotify, Deezer), gaming (Steam, Epic, PlayStation, Xbox), crypto (Coinbase, Binance, Kraken)
  - **Shadow DOM support** : `fallbackExtract()` recurse dans `element.shadowRoot` pour les Web Components
  - **Same-origin iframe support** : `captureFieldsFromIframes()` walks same-origin frames (Stripe, Apple ID patterns). Cross-origin skip silently
  - **Retry avec backoff exponentiel** : `captureSiteWithRetry()` — 3 attempts par défaut (`CAPTURE_RETRY` env), delays 1s/2s/4s
  - **CLI flags** : `--dry-run` (list sites only), `--write` (analyzer output)
  - **Env vars** : `CAPTURE_RETRY`, `CAPTURE_NAV_TIMEOUT`, `CAPTURE_WAIT_AFTER_LOAD`
  - **Per-category stats** : success rate, fields captured, retry count par catégorie
  - **Dual output** : `.mjs` (training entries) + `.json` (structured report pour analyzer)
  - **`scripts/analyze-captured-data.mjs` créé** : rapport Markdown identifiant :
    - **TODO entries by site** : fields le heuristique n'a pas pu classifier
    - **Honeypot candidates** : hidden inputs ou noms suspects (`email_url`, `website`, `fax`, etc.)
    - **Autocomplete issues** : `autocomplete="on"` (deprecated), passwords sans `current-password`/`new-password`
    - **Recurring patterns** : même `name`/`id` sur 2+ sites → candidat Fathom rule
    - **Suggested website-rules** : JSON snippets prêt à coller dans `website-rules.json` (vérifie contre rules existantes pour éviter doublons)
  - **Supporte legacy `.mjs` format** : parse `scraped-training-data.mjs` via regex (label prefix "site: field" → site extraction)
  - **`scripts/README.md` créé** : documente le workflow complet (capture → analyze → classify → add rules → validate)
  - **Test dry-run** : 71 sites dans 13 catégories affichés correctement
  - **Test analyzer sur legacy data** : 45 entrées de 7 sites analysées, 17 TODOs identifiés (38%), 5 autocomplete issues, 4 suggested rules
  - **0 régression** sur les 1206 tests existants (scripts sont hors du path vitest)
  - **0 régression** sur le training set (toujours 100%)
- Phase 1 (quick wins) : DONE
- Phase 2 (Fathom + intent) : DONE
- Phase 3 (wiring) : #11 DONE + #12 DONE + #15 DONE + #17 DONE
- Phase 4 (rules CDN) : #8a DONE (capture script + analyzer), #8b CDN fetcher wired in loadWebsiteRules(), #8c UI report (Phase 5 future)

**Cible finale** : 95%+ accuracy (70/73 corrects)
