<div align="center">
  <img src="https://vaultkeepr.xyz/logos/vaultkeepr-shield-og.png" alt="VaultKeepR" width="96" />

  # VaultKeepR

  The open-source SDK, Solidity contracts, and the browser-extension, iOS, Android, web and CLI clients behind VaultKeepR, a zero-knowledge password manager.

  [**vaultkeepr.xyz**](https://vaultkeepr.xyz/)

  [X @Vaultkeepr_xyz](https://x.com/vaultkeepr_xyz) · [LinkedIn](https://www.linkedin.com/company/vaultkeepr/) · [Farcaster](https://farcaster.xyz/vaultkeepr.eth) · [Mastodon](https://infosec.exchange/@vaultkeepr) · [X @0xJust1](https://x.com/0xJust1)

  [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
  [![CI](https://github.com/VaultKeepR/vaultkeepr-public/actions/workflows/ci.yml/badge.svg)](https://github.com/VaultKeepR/vaultkeepr-public/actions/workflows/ci.yml)
  [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/VaultKeepR/vaultkeepr-public/badge)](https://securityscorecards.dev/viewer/?uri=github.com/VaultKeepR/vaultkeepr-public)
  [![OpenSSF Best Practices](https://www.bestpractices.dev/projects/14491/badge)](https://www.bestpractices.dev/projects/14491)
  [![OpenSSF Baseline](https://www.bestpractices.dev/projects/14491/baseline)](https://www.bestpractices.dev/projects/14491)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178c6.svg?logo=typescript&logoColor=white)](./packages)
  [![Solidity](https://img.shields.io/badge/Solidity-0.8.20-363636.svg?logo=solidity&logoColor=white)](./contracts)
  [![Base](https://img.shields.io/badge/deployed%20on-Base%20L2-0052FF.svg?logo=ethereum&logoColor=white)](https://basescan.org)
  [![GitGem](https://gitgem.org/api/badge/github/VaultKeepR/vaultkeepr-public.svg)](https://gitgem.org/VaultKeepR/vaultkeepr-public)
  [![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/github-com-vaultkeepr-vaultkeepr-public-tree-main-packages-mcp-agent)
  [![VaultKeepR MCP Agent on mcprush](https://mcprush.com/badge/vaultkeepr-mcp-agent/score.svg)](https://mcprush.com/to/vaultkeepr-mcp-agent?ref=badge)
</div>

## What this repository is

VaultKeepR is a password manager. This repository contains its reusable building blocks: the cryptographic SDK packages shared by every VaultKeepR client, and the Solidity contracts that anchor vault locations, recovery fragments, and digital inheritance (Premium) on Base.

It also carries the clients that are developed in the open: the browser extension, the iOS app, the Android app and the Next.js web app under `apps/`, and the command line and agent clients under `packages/`. Except for the bundled third-party site icons in `packages/site-icons`, which are under CC0 / CC BY 4.0 as applicable and attributed in [`NOTICE.md`](./packages/site-icons/NOTICE.md), everything here is MIT and safe to reuse in your own projects.

## Get the apps

| Platform | Store |
|---|---|
| iOS | [App Store](https://apps.apple.com/fr/app/vaultkeepr-encrypted-vault/id6759988698) |
| Chrome | [Chrome Web Store](https://chromewebstore.google.com/detail/cdonfcgaaigbjdbkejekkggoicnbnmjk) |
| Android | [Google Play](https://play.google.com/store/apps/details?id=xyz.vaultkeepr.app) |

The page [vaultkeepr.xyz/download](https://vaultkeepr.xyz/download) lists every option: the browser extension, the iOS and Android apps, the agent CLI and the self-hosted IPFS node.

## Self-hosted node

To sync through an IPFS node you run yourself, see [`node/`](./node): the installer and control scripts for Linux, macOS and Windows, plus the operational guide in [`node/SELF-HOSTING.md`](./node/SELF-HOSTING.md). The installers are published in the [vaultkeepr-node releases](https://github.com/VaultKeepR/vaultkeepr-node/releases/latest), so the documented download URLs keep pointing there.

## Packages

All SDK packages are published to npm under the [`@vaultkeepr`](https://www.npmjs.com/org/vaultkeepr) scope.

```bash
npm install @vaultkeepr/core
```

| Package | npm | Description |
|---|---|---|
| [`core`](./packages/core) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/core)](https://www.npmjs.com/package/@vaultkeepr/core) | Vault crypto: XChaCha20-Poly1305, Argon2id, ECIES envelopes, TOTP, passkeys, BIP-39, import/export for 10+ manager formats |
| [`sync`](./packages/sync) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/sync)](https://www.npmjs.com/package/@vaultkeepr/sync) | Cross-device synchronization built on Automerge CRDTs |
| [`ipfs`](./packages/ipfs) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/ipfs)](https://www.npmjs.com/package/@vaultkeepr/ipfs) | Content-addressed vault storage: CID handling and multi-gateway fetching with failover |
| [`recovery`](./packages/recovery) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/recovery)](https://www.npmjs.com/package/@vaultkeepr/recovery) | Fragmented recovery with on-chain contract reads (Base) |
| [`fragmented-server`](./packages/fragmented-server) | — | Fragmented recovery manifest store and setup HTTP handler for self-hosted servers |
| [`smart-account`](./packages/smart-account) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/smart-account)](https://www.npmjs.com/package/@vaultkeepr/smart-account) | ERC-4337 smart account: identity derivation and on-chain sync |
| [`wallet-messages`](./packages/wallet-messages) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/wallet-messages)](https://www.npmjs.com/package/@vaultkeepr/wallet-messages) | EIP-4361 and delegation message schemas for signed sessions |
| [`cloud`](./packages/cloud) | — | Zero-knowledge encrypted cloud storage (S3-compatible) |
| [`alias`](./packages/alias) | — | Email alias forwarding (Postfix/Dovecot integration) |
| [`premium`](./packages/premium) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/premium)](https://www.npmjs.com/package/@vaultkeepr/premium) | License key validation and tier limits |
| [`logger`](./packages/logger) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/logger)](https://www.npmjs.com/package/@vaultkeepr/logger) | Structured logging that redacts keys, CIDs, and addresses |
| [`i18n`](./packages/i18n) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/i18n)](https://www.npmjs.com/package/@vaultkeepr/i18n) | Internationalization (English, French) |
| [`ui`](./packages/ui) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/ui)](https://www.npmjs.com/package/@vaultkeepr/ui) | Shared React components (Tailwind + shadcn) |
| [`site-icons`](./packages/site-icons) | — | Bundled site icons with third-party attribution ([NOTICE](./packages/site-icons/NOTICE.md)) |
| [`sentry`](./packages/sentry) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/sentry)](https://www.npmjs.com/package/@vaultkeepr/sentry) | Error tracking adapters (browser, React Native) |
| [`legacy`](./packages/legacy) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/legacy)](https://www.npmjs.com/package/@vaultkeepr/legacy) | Digital inheritance (Premium): envelope arming, on-chain registration, claims and beneficiary management |
| [`ocr-native`](./packages/ocr-native) | — | Native OCR module (VisionKit on iOS, ML Kit on Android) |
| [`cli`](./packages/cli) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/cli)](https://www.npmjs.com/package/@vaultkeepr/cli) | Command line client: unlock, list, read and edit a vault from a terminal |
| [`agent-cli`](./packages/agent-cli) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/agent-cli)](https://www.npmjs.com/package/@vaultkeepr/agent-cli) | Agent command line client: holds a mandate and acts on the vault within its scope |
| [`agent-http`](./packages/agent-http) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/agent-http)](https://www.npmjs.com/package/@vaultkeepr/agent-http) | HTTP bridge exposing the agent client to a co-located process |
| [`mcp-agent`](./packages/mcp-agent) | [![npm](https://img.shields.io/npm/v/@vaultkeepr/mcp-agent)](https://www.npmjs.com/package/@vaultkeepr/mcp-agent) | MCP server exposing agent tools over the same mandate model |

### Command line and agent tooling

```bash
# A vault from a terminal
npm install -g @vaultkeepr/cli
vaultkeepr --help

# Agent client and its HTTP bridge
npm install @vaultkeepr/agent-cli @vaultkeepr/agent-http

# MCP server (stdio) for agent mandates, driven by the agent client
npm install -g @vaultkeepr/agent-cli @vaultkeepr/mcp-agent
```

`@vaultkeepr/mcp-agent` is published on npm and ships the `vaultkeepr-mcp`
binary, which speaks MCP over stdio and needs `vaultkeepr-agent` on `PATH` (or
`VK_AGENT_CLI_BIN` pointing at it).

## Clients

| Client | Path | Scope of the published build |
|---|---|---|
| Browser extension | [`apps/extension`](./apps/extension) | Manifest V3. Talks to the backend API over HTTPS. |
| iOS app | [`apps/ios`](./apps/ios) | Expo/React Native project, with the credential provider extension. |
| Android app | [`apps/android`](./apps/android) | Expo/React Native project, with the autofill service. |
| Web app | [`apps/web`](./apps/web) | Next.js web client (vault, pairing, marketing, blog) and its self-hosted API routes. |

## Smart contracts

| Contract | Description |
|---|---|
| [`VaultKeeperCidRegistry`](./contracts/src/VaultKeeperCidRegistry.sol) | On-chain CID registry (deployed; the SDK no longer writes to it) |
| [`VaultKeeperFragments`](./contracts/src/VaultKeeperFragments.sol) | On-chain storage for recovery fragments (v2, per-slot nonce): [`0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E`](https://basescan.org/address/0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E) |
| [`VaultKeeperLegacy`](./contracts/src/VaultKeeperLegacy.sol) | Time-locked digital inheritance (Premium): keeps a reference and the delays; encrypted envelopes are stored off the blockchain |

All three are deployed on Base L2 and covered by Foundry tests (`forge test`).

## Security model

- **Zero-knowledge**: the master password never leaves the user's device.
- **Encryption**: XChaCha20-Poly1305 AEAD with Argon2id key derivation (t=3, m=64 MiB, p=4).
- **On-device AI**: the SLM engine (auto-tagging, breach summary) runs locally. No vault data reaches a server.
- **Dependencies**: `@noble/*` for ciphers, curves, and hashes. `viem` for Ethereum types and clients.
- **Logging**: keys, CIDs, and addresses are redacted at the logger level.
- **Threat model**: assets, adversaries, trust boundaries, and accepted
  limitations are documented in [`docs/THREAT_MODEL.md`](./docs/THREAT_MODEL.md).

See [`SECURITY.md`](./SECURITY.md) to report a vulnerability.

## Quick start

Requirements: Node.js 20+, pnpm 9+, Foundry (contracts only).

> The SDK packages are published to npm under the [`@vaultkeepr`](https://www.npmjs.com/org/vaultkeepr) scope: `npm install @vaultkeepr/core`.

```bash
pnpm install
pnpm build
pnpm test
```

Contracts:

```bash
cd contracts
forge install
forge test
```

## Project layout

```
vaultkeepr-public/
├── packages/        21 packages: SDK, CLI, agent clients and bundled site icons (see table above)
├── apps/            browser extension, iOS app, Android app, web app
├── contracts/       Solidity sources + Foundry tests (Base L2)
├── turbo.json       build/test task graph
└── pnpm-workspace.yaml
```

## Versioning

SDK packages version independently within the workspace (`pnpm publish` per package — check the npm badge above for the live version of each). Repository tags (`vX.Y.Z`) publish the SDK packages with SLSA build provenance — see [Releases](https://github.com/VaultKeepR/vaultkeepr-public/releases) and [SECURITY.md](./SECURITY.md).

## License

MIT. See [`LICENSE`](./LICENSE).

---

## Français

### Ce dépôt

VaultKeepR est un gestionnaire de mots de passe. Ce dépôt contient ses briques réutilisables : les packages SDK cryptographiques partagés par tous les clients VaultKeepR, et les contrats Solidity qui ancrent sur Base la localisation des coffres, les fragments de récupération et l'héritage numérique.

Les clients développés ici (extension navigateur, apps iOS et Android, application web Next.js, CLI et agents) sont sous licence MIT, réutilisables dans vos projets.

### Obtenir les applications

| Plateforme | Boutique |
|---|---|
| iOS | [App Store](https://apps.apple.com/fr/app/vaultkeepr-encrypted-vault/id6759988698) |
| Chrome | [Chrome Web Store](https://chromewebstore.google.com/detail/cdonfcgaaigbjdbkejekkggoicnbnmjk) |
| Android | [Google Play](https://play.google.com/store/apps/details?id=xyz.vaultkeepr.app) |

La page [vaultkeepr.xyz/download](https://vaultkeepr.xyz/download) rassemble toutes les options : extension navigateur, apps iOS et Android, CLI agent et nœud IPFS auto-hébergé.

### Modèle de sécurité

- **Zéro connaissance** : le mot de passe maître ne quitte jamais l'appareil.
- **Chiffrement** : XChaCha20-Poly1305 AEAD avec dérivation Argon2id (t=3, m=64 MiB, p=4).
- **IA locale** : le moteur SLM (auto-tagging, résumé de brèche) s'exécute sur l'appareil. Aucune donnée du coffre n'est envoyée à un serveur.
- **Dépendances** : `@noble/*` pour le chiffrement, les courbes et les hachages. `viem` pour les types et clients Ethereum.
- **Journalisation** : clés, CID et adresses sont masqués au niveau du logger.
- **Modèle de menaces** : biens protégés, adversaires, frontières de confiance
  et limites acceptées sont documentés dans [`docs/THREAT_MODEL.md`](./docs/THREAT_MODEL.md).

Voir [`SECURITY.md`](./SECURITY.md) pour signaler une vulnérabilité.

### Démarrage rapide

Prérequis : Node.js 20+, pnpm 9+, Foundry (contrats uniquement).

> Les packages SDK sont publiés sur npm sous le scope [`@vaultkeepr`](https://www.npmjs.com/org/vaultkeepr) : `npm install @vaultkeepr/core`.

```bash
pnpm install
pnpm build
pnpm test
```

Contrats :

```bash
cd contracts
forge install
forge test
```

### Licence

MIT. Voir [`LICENSE`](./LICENSE). Les icônes tierces embarquées dans `packages/site-icons` sont attribuées dans [`NOTICE.md`](./packages/site-icons/NOTICE.md).
