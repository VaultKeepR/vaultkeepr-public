# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
All packages are versioned together (see the README "Versioning" section).

## [Unreleased]

### Added

- `fragmented-server`: server-side fragmented recovery manifest store and
  framework-neutral setup HTTP handler, with focused store and route tests;
  optional host-supplied passkey verification through
  `createFragmentedSetupHandler`, fail-closed when unconfigured or rejected.
- New SDK modules: `core` key join (`key-join`), recovery code
  (`recovery-code`) and account state rules (`account-state`); `smart-account`
  key passage and keyed account migration; `premium` device limits per tier
  and licence choice.
- `mcp-agent`: MCP Registry metadata (`server.json`, `mcpName` in
  `package.json`) so the server can be listed in the official MCP Registry.
  Version 0.1.1 carries the new metadata; 0.1.0 stays as published.

### Changed

- Versions: `core`, `smart-account`, `legacy` and `premium` move to 0.2.0; `recovery` moves to 0.1.3. Other packages keep their version.
- Release assets: GitHub Releases carry SDK artifacts only. Client app binaries (APK, IPA, browser extension zips) are no longer attached to this repository.
- `smart-account`: the on-chain CID publish path is removed (`publishCidOnChain`
  and the on-chain sync). CIDs are stored only on the sync server. **Breaking.**
- `core`: `computeApiPinHash(pin, keyHex)` takes the share URL key and keys the
  API PIN proof with it (HMAC-SHA256). **Breaking** for callers of the previous
  one-argument function. Shares created before this release cannot be opened
  after it. `core` and `smart-account` move to 0.2.0 for these breaking changes.
- `legacy`: `syncBeneficiariesToIpfs` takes a `proofFor(action)` callback that
  returns the owner proof for each request (`upload`, then
  `legacy-beneficiaries`). The `delegationSignature`, `sessionId`,
  `expiryTimestamp`, `signature` and `message` fields of `BeneSyncAuthOptions`
  are removed. **Breaking** for callers that pass them.
- npm packaging: every published package (`@vaultkeepr/*`, 12 packages) now
  ships a README and points `homepage` at `vaultkeepr.xyz`; patch bumps
  (`core`/`sync` 0.1.3, others 0.1.2) so the metadata lands on npmjs.org.

### Security

- `core`: the API PIN proof sent to the server was an unkeyed SHA-256 of the PIN,
  which a server holding it could invert offline in about a million steps. It is
  now keyed by the share URL key, which the server never receives.
- `recovery`: fragment payloads are validated before decryption (version,
  nonce and ciphertext length), the recovered master key is wiped with
  `secureWipe`, and adversarial tests cover corrupted, duplicated and
  cross-vault shares, version and auth-tag tampering, and truncated nonces.
- CI supply-chain hardening: all GitHub Actions pinned to full commit SHAs,
  least-privilege workflow permissions, CodeQL `security-extended` scanning,
  Dependabot (npm + github-actions, weekly) with automated security fixes,
  secret scanning with push protection, and branch protection on `main`.

## [1.8.15] -- 2026-12-27

Version 1.8.15 covers Chrome extension 1.8.15, iOS 1.8.15 (build 39) and Android 1.8.15 (versionCode 58).
1.8.14 was an extension-only release; iOS and Android move directly from 1.8.13 to 1.8.15.
No action required: existing vaults stay readable.

### Extension (Chrome) -- 1.8.14 -> 1.8.15

#### Fixed
- **Fragmented vault (Shamir), on-chain storage through signed relay**: the extension signs the fragment storage request in the service worker, then checks the relay response and on-chain ownership before reporting success. Fragmented vault setup is authenticated with a dated proof and checked server-side for the paid plan; a refusal shows a clear message and no local share is saved before success.
- **Shamir manifest recovery**: manifests created with a Smart Account (AA) are found through the AA lookup hash, with a fallback to the legacy key.
- **Verified digital inheritance invitation**: sending an invitation now carries a dated owner proof, and the server response is checked before any success message. A Premium refusal, a proof refusal or another error shows a distinct message; on failure, the beneficiary is not added and the entered fields are kept.
- **Digital inheritance, Premium access**: creating and changing an inheritance requires Premium, Cloud Pro or Ultimate. A free account keeps read access to an existing inheritance, claim links and revocation, without heartbeat, invitation or changes; metadata sync is stopped outside Premium.
- **Post-import passkey offer**: the offer appears once on a supported device, only after an explicit import, pairing or recovery, never after an ordinary password, device-key or backup-password unlock. Enrollment is additive and keeps existing passkeys; the offer is now styled as a modal (backdrop, card, buttons, busy, error and success states).
- **Settings rows**: the action moves to its own line below the text at narrow popup widths, without truncating FR/EN labels.
- **Lighter background bundle**: the service worker no longer bundles Readability, which stays in the offscreen document; the extension budget is met without minifying shipped code.

### iOS -- 1.8.13 -> 1.8.15 (build 37 -> 39)

#### Fixed
- **Fragmented vault (Shamir)**: setup authenticated with a dated proof and a server-side paid-plan check; on-chain storage through the existing signed relay (EIP-712 signature); manifest recovery under the Smart Account (AA) lookup hash with a fallback to the legacy key.
- **Post-import biometric offer**: the offer is armed only by explicit imports and recoveries, never by an ordinary unlock; an existing biometric preference is preserved.
- **Digital inheritance invitation**: sending an invitation and generating an invite link carry a dated owner proof.
- **Digital inheritance, Premium access**: paywall for a free account without an active inheritance; an existing inheritance stays readable and revocable in read-only mode, without heartbeat, activation, edits or invitation. Claiming remains open even after the owner's Premium expires.
- **Xcode project**: the Secure Enclave native module referenced by the project is tracked in the repository and identical to the plugin.

### Android -- 1.8.13 -> 1.8.15 (versionCode 56 -> 58)

#### Fixed
- **Fragmented vault (Shamir)**: setup authenticated with a dated proof and a server-side paid-plan check; on-chain storage through the existing signed relay (EIP-712 signature); manifest recovery under the Smart Account (AA) lookup hash with a fallback to the legacy key.
- **Post-import biometric offer**: the offer is armed only by explicit imports and recoveries, never by an ordinary unlock; an existing biometric preference is preserved.
- **Digital inheritance invitation**: sending an invitation and generating an invite link carry a dated owner proof.
- **Digital inheritance, Premium access**: paywall for a free account without an active inheritance; an existing inheritance stays readable and revocable in read-only mode, without heartbeat, activation, edits or invitation. Claiming remains open even after the owner's Premium expires.

### Digital inheritance, server, documentation and blog

#### Fixed
- **Server-side Premium check**: creating and changing an inheritance (envelope, beneficiaries, latest pointer, invitations, activation and call encoding) reads the server's entitlement records and never trusts a client flag. Reading, claiming, notifications and revocation remain available; existing configurations of a free account are preserved in read-only mode.
- **Dated proofs**: creating and changing an inheritance, including invitation, invite token, activation and call encoding, checks a dated owner proof.
- **Digital inheritance wording**: documentation, fact sheets and articles align on the Premium feature, a beneficiary designated by email address or account identifier, one encrypted envelope per beneficiary stored off-chain, the contract keeping a reference and the delays, claiming with the registered account or the link received by email, network fees that may remain the beneficiary's responsibility depending on the designation method, and XChaCha20-Poly1305. Unsourced figures and Shamir or "3 of 5" mentions for inheritance are removed; Shamir remains fragmented recovery.
- **Blog and redirects**: duplicates are merged, internal links and hreflang corrected, eight legacy URLs redirected with 301 responses, email and legal copy aligned, and the yearly price shown in public strings aligned to €17.99.

## [v0.1.0]

### Added

- Initial public release of the zero-knowledge SDK packages:
  `core`, `sync`, `ipfs`, `recovery`, `premium`, `wallet-messages`,
  `smart-account`, `cloud`, `alias`, `logger`, `i18n`, `ui`, `sentry`,
  `legacy`, and `ocr-native`.
- Solidity smart contracts (Base L2) anchoring vault locations, recovery
  fragments, and digital legacy, with Foundry test suites.
- Security policy (`SECURITY.md`) and one-page threat model (`docs/THREAT_MODEL.md`).

[Unreleased]: https://github.com/VaultKeepR/vaultkeepr-public/compare/v0.1.0...HEAD
[v0.1.0]: https://github.com/VaultKeepR/vaultkeepr-public/releases/tag/v0.1.0
