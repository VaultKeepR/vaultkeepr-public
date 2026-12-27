# Architecture & Package Map

## Overview

pnpm + Turborepo monorepo (`vaultkeepr-core`). 19 MIT packages under `packages/*` (npm scope `@vaultkeepr`), the browser extension and the iOS/Android apps under `apps/*`, plus a Foundry project under `contracts/` (Base L2). The web app, the backend API and the enterprise server live in private repos — never reference or modify them here. The extension reaches the private backend API over HTTPS; no server code is published here.

## Package Inventory

| Package | Role | Depends on |
|---|---|---|
| `@vaultkeepr/core` (0.1.2) | Hub: vault crypto (XChaCha20-Poly1305, Argon2id), ECIES envelopes, TOTP, passkeys, BIP-39, password health, 3-way merge, importers for 10+ manager formats | logger, `@noble/*`, ethers, viem, fflate |
| `@vaultkeepr/sync` | Automerge CRDT vault sync (`crdtVault`, `tombstones`, `schema`, `compat`) | core |
| `@vaultkeepr/ipfs` | CID handling, multi-gateway fetch with failover | — |
| `@vaultkeepr/cloud` | Zero-knowledge S3-compatible encrypted storage (`cloud-crypto`, `cloud-manager`, `cloud-sharing`, `cloud-validation`) | core, ipfs |
| `@vaultkeepr/recovery` | Shamir secret-sharing fragments + on-chain reads (`fragmented-vault`, `contract-fragment`) | core |
| `@vaultkeepr/legacy` | Digital inheritance (Premium): heartbeat, beneficiary, contract bindings, encrypted off-chain envelopes | core, ipfs, logger, premium |
| `@vaultkeepr/smart-account` | ERC-4337 Kernel account + Pimlico paymaster (`identity`, `kernel`, `owner`) | core, logger |
| `@vaultkeepr/alias` | Email alias forwarding (Postfix/Dovecot); server-side binaries + `pg` migrations | — (standalone) |
| `@vaultkeepr/logger` | Structured logging with automatic CID/key/address redaction | — |
| `@vaultkeepr/premium` | License key validation, tier limits | — |
| `@vaultkeepr/sentry` | Sentry adapters (browser, react-native) with privacy scrubber | — |
| `@vaultkeepr/i18n` | Translations (EN, FR) | — |
| `@vaultkeepr/ui` | Shared React components (Tailwind + shadcn), exports `./theme.css` | — |
| `@vaultkeepr/wallet-messages` | EIP-4361 + delegation message schemas | — |
| `@vaultkeepr/ocr-native` | Native OCR (VisionKit iOS, ML Kit Android) | logger |
| `@vaultkeepr/cli` | Command line client: unlock, list, read and edit a vault | core, sync, ipfs, logger |
| `@vaultkeepr/agent-cli` | Agent client: holds a mandate and acts inside its scope | core, logger |
| `@vaultkeepr/agent-http` | HTTP bridge in front of the agent client | agent-cli, logger |
| `@vaultkeepr/mcp-agent` | MCP server exposing the agent tools | agent-cli, logger |

## Apps

| App | Path | Notes |
|---|---|---|
| Browser extension | `apps/extension` | Manifest V3, workspace member with its `popup-src`; `node build.js` writes `dist/`. Its server side (backend, enterprise SSO) is not in this repository. |
| iOS app | `apps/ios` | Expo/React Native; native modules under `modules/`, credential provider extension under `plugins/` and a Swift target. |
| Android app | `apps/android` | Expo/React Native; autofill service and credential provider in Kotlin. |

The web app, the backend API and the enterprise server are not part of this repository.

## Contracts ↔ SDK Correspondence

| Contract (`contracts/src/`) | Role | SDK counterpart |
|---|---|---|
| `VaultKeeperCidRegistry.sol` | On-chain CID registry; no SDK client writes to it | none |
| `VaultKeeperFragments.sol` | On-chain recovery fragments | `recovery/contract-fragment.ts` |
| `VaultKeeperLegacy.sol` | Time-locked digital inheritance (Premium): keeps a reference and the delays; encrypted envelopes are stored off the blockchain | `legacy/contract.ts` |

Each contract has a matching Foundry test in `contracts/test/*.t.sol`.

## Build Task Graph

Turbo (`turbo.json`): `build` dependsOn `^build`; `lint`, `test` dependOn `^build`. Build dependencies before consumers. Build output is `dist/` via tsup.

## Known Conventions Deviations

- `smart-account` ships raw TS source (`main: ./src/index.ts`) — not dist-built.
- `alias` is server-side with binaries (`vaultkeeper-forward`) and DB migrations.
- `ocr-native` has no build/test scripts (native module wrapper).