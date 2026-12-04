# VaultKeepR — browser extension

Manifest V3 extension (React 19 + Vite) that autofills and saves credentials.
The vault is decrypted locally; secrets never leave the device in cleartext.

- `content-src/` — content scripts: field detection, overlays, autofill.
- `background-src/` — service worker: messaging, unlock, rate limiting.
- `popup-src/` — React popup UI (plain CSS, not Tailwind).
- Build: [`BUILD.md`](./BUILD.md). Architecture & protocols: [`docs/`](./docs).

## Tests

```bash
cd apps/extension
npx vitest run --config vitest.config.ts --testTimeout 120000
```

Run them from `apps/extension` (the config provides jsdom + setup); running
from `popup-src` fails with "document is not defined".

## Browser support

| Browser | Status | Notes |
|---|---|---|
| Chrome (MV3) | **Shipped** | Primary target; Chrome Web Store. |
| Firefox | **Discontinued** | No build or package from 1.8.11 onward. Earlier releases stay in the changelog. |
| Edge, Brave, Opera (Chromium) | Works in practice, **not validated** | They load the Chrome build, but manifest/UX is not tested against them. |
| Arc, Kiwi (Android) | Works in practice, **not validated** | Same Chromium caveat. |
| Safari | **Not supported** | Different extension model; no build. |

What is actually tested today: unit/contract suites run under jsdom, and the CI
validation harness (`.github/workflows/field-detection-ci.yml`) drives
**Chromium** (Playwright) against real pages. There is **no automated coverage
for the other Chromium browsers** (Firefox is no longer maintained since 1.8.11) — closing that gap (a browser
matrix CI job) is tracked as C17 in [`docs/CRITICAL_ISSUES.md`](../../docs/CRITICAL_ISSUES.md).
