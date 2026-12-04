# BUILD.md — Building the VaultKeepR extension from source (Chrome; Firefox discontinued from 1.8.11)

This archive is the `apps/extension` workspace of the VaultKeepR monorepo.
The submitted bundle is built from exactly this source with the steps below.

## Requirements

- Node.js >= 20, npm >= 10
- No native modules, no post-install network fetches

## Build (Chrome)

Run from the monorepo root (npm workspaces — local `@vaultkeepr/*` packages
resolve from there):

    npm install
    cd apps/extension
    npm run build

Firefox is no longer built from 1.8.11 (decision 2026-10-20): there is no `build:firefox` script and no `dist-firefox/` output.

## Production build and packaging

    npm run package

This sets `PROD_PACKAGE=1` (esbuild `NODE_ENV=production`), rebuilds the Chrome
output (`dist/`) and produces:

- `vaultkeepr-extension-v<version>.zip` (Chrome)
- `vaultkeepr-extension-source.zip` (this archive)

No Firefox output is built or packaged from 1.8.11.

## Production differences vs dev build

- `NODE_ENV=production` — the landing-screen demo button and demo data are
  gated out (`background-src/demo-vault.js` is replaced by
  `demo-vault-stub.js`).
- `debug-page-inject.js` is removed from `content_scripts`.
- No `update_url` is declared; no analytics, telemetry or tracking code
  is bundled (the strings `mixpanel`, `amplitude`, `plausible`, `fathom`,
  `sentry` that a source scan may surface belong to the TOS analyzer's
  static tracker-domain lists and the internal rule-engine name — see
  submission notes).

## Layout

- `manifest.json` — the extension manifest (Chrome).
- `background-src/index.js` — background service worker entry
- `content-src/main.ts` — content scripts entry (overlays under
  `content-src/overlays-v2/`)
- `popup-src/src/` — React popup
- `build.js` — esbuild bundler (bundles are emitted unminified)
- `scripts/package.js` — production build + zip packaging

The internal `@vaultkeepr/*` libraries (core, logger, i18n, ipfs,
wallet-messages, premium, alias, cloud, sentry, sync) are monorepo
packages bundled into the submitted output; their code appears unminified
in the bundles for inspection.
