# VaultKeeperFragments v2 cutover (Base mainnet, chain 8453)

Status: **v2 deployed on Base mainnet; clients, SDK reads and relay target v2
only**. No historical customer record migration or legacy-read fallback is
included.

## Deployment facts

| Role | Base 8453 address | Notes |
|---|---|---|
| Active v2 contract | `0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E` | Nonce EIP-712 domain `"2"`, 5-arg `storeFragmentMeta`, `fragmentNonce`. Creation receipt `0x77c6a53deee831b50015cd32cbb0a1f9cc2e12c08d19eee06a0977baebd3de12` succeeded at block `73945923`. |

The previous v1 contract is not referenced by current clients, relay or
configuration. Its owner must pause it before rollout to stop old direct-write
clients from creating stranded records.

Read-only checks at preparation time: the v2 contract has runtime code on Base
8453 and answers `fragmentNonce(bytes32)`, while the previous v1 deployment does
not expose that selector. The v2 creation receipt has status `0x1` and the
expected contract address. No fragment payload, lookup hash or owner was
exported. The bounded public signal already collected showed no observed v1
fragment usage (BaseScan address page only creation transaction; sampled log
windows empty), but it is not treated as proof of full history because the
owner provided the production context.

## Minimal v2 compatibility model

- **One active address:** the v2 contract is used everywhere for new setup,
  writes, nonce/owner reads, EIP-712 `verifyingContract`, recovery and relay
  target. `FragmentContractConfig` carries only `contractAddress`.
- **Relay:** requires a decimal `nonce` and sends the 5-arg `storeFragmentMeta`
  call to v2. Requests without a nonce (older relay clients) get
  `400 Missing required parameters` before any relayer key check, RPC
  simulation or transaction. A legacy request can therefore not create a v1
  record through the API.
- **Extension setup on-chain** remains deprecated/disabled; recovery reads v2.
- **New writes only v2:** Web, iOS (wallet direct and nonce-relay paths) and
  Android direct setup all target v2.

## Older distributed clients during rollout

Old cached Web pages and old iOS anonymous/wallet-connected builds use the
previous nonce-less relay request shape against v1; old Android and iOS
wallet-connected builds also contain a direct `storeFragment` call pinned to
the v1 address baked into the old app.

- Through the relay: old nonce-less requests fail closed with 400, so no v1
  creation occurs via the server.
- Through a direct wallet call: the server cannot stop an old app from sending a
  transaction directly to v1. **If v1 is not paused**, such an old build can
  create a v1 fragment after the v2 cutover; new v2-only clients will not read
  it, making it a stranded record. Because no customer has used fragments, no
  migration is needed, but this rollout hazard must be closed.
- **Required guard:** before deploying the cutover, the v1 contract owner calls
  `pause()` on v1 (owner-only transaction, separately authorized). `storeFragment`,
  `storeFragmentMeta` and `deleteFragment` then revert with `Pausable: paused`,
  while public views remain readable. Verify `paused()` on v1 read-only before
  client distribution. If the owner decides not to pause v1, old direct-write
  clients remain a stranded-record risk and must be updated/retired before
  cutover.
- Rollback caveat: restoring the previous Web artifact/config returns clients
  to v1 behavior only if the owner also unpauses v1; v2 records already written
  stay on-chain and readable by v2 clients.

## Configuration files and environment variables

Contract addresses are public; never commit deployment environment files or any
relayer key. No `*_LEGACY` variable is read by the cutover code; remove any stale
one from target environments so the release stays single-address.

### Web + relay

```dotenv
NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS=0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E
```

- Update or remove `NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE` if it still
  contains a previous v1 address; the generic variable has priority, and the
  relay reads the same generic override before its v2 default.
- `NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_SEPOLIA` remains separate and unchanged.
- `NEXT_PUBLIC_*` values are inlined into the Web bundle: changing them requires
  a full `next build`, not just a restart. The relay reads its variables at
  runtime from the service environment.

### Mobile (EAS preview + production)

Both `apps/ios/eas.json` and `apps/android/eas.json`:

```dotenv
EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS=0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E
```

- Web env name is `NEXT_PUBLIC_*`; native env name is `EXPO_PUBLIC_*`.
- Android writes directly to `EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS`; iOS uses
  that address for direct writes, nonce reads, EIP-712 domain and relay setup;
  both read recovery from it.

### Chrome extension

`apps/extension/config.json` (copied to `dist/config.json` by `build.js`):

```json
{
  "fragmentContractAddress": "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E"
}
```

## Readiness and release order

1. **Readiness**: independent review on the exact candidate SHA and owner
   release GO. Verify read-only chain proof (v2 receipt/code/`fragmentNonce`,
   v1 code and `paused()` status) and confirm server env has the v2 address
   with no stale `_BASE` v1 override.
2. **Protect the cutover**: owner-only `pause()` on v1 (separately authorized)
   before new clients/relay are exposed, to block old direct-write clients from
   creating stranded v1 records. Verify `paused()` read-only. Do not export
   fragments or owners.
3. **Build artifacts**: rebuild Web from the reviewed SHA with the v2 server env
   (required for `NEXT_PUBLIC_*`); rebuild the extension from its updated config;
   build/stage iOS and Android candidates with the v2 EAS env. Record the Web
   build fingerprint and exact SHAs.
4. **Deploy Web + relay first**: switch the single address to v2. Confirm old
   nonce-less relay requests return 400 before relayer/RPC and new v2 requests
   route to v2 (non-mutating tests/smoke; a live chain write requires separate
   release authorization and synthetic data only).
5. **Distribute clients in stages**: extension, then iOS/Android staged store
   rollout with the v2 address. New clients read/write v2 only; old clients are
   fail-closed for relay writes and fail on v1 direct writes because v1 is
   paused. Extension setup on-chain remains disabled.
6. **Rollback**: keep the previous Web artifact and deployment environment backup
   before release. If the new Web/relay regresses, halt client rollout and
   restore the previous build/env; v1 must be unpaused by its owner if reverting
   to v1 client behavior. Never point the new v2 nonce signer/relay at v1 (it
   fails closed). v2 records already written remain on-chain and readable by v2
   clients; no fragment store migration is performed.

## Verification and limits

- Synthetic v2 setup/read/recovery is covered by recovery tests, Web
  `ShamirRecovery` component test, and iOS/Android/Chrome config/source tests.
- Relay tests pin the v2 address/5-arg ABI, verify old no-nonce requests get
  400 with no simulate/write, verify a legacy env variable cannot redirect a
  nonce request, and retain strict `InvalidNonce` -> 409 mapping.
- Verification uses synthetic fragments only. It does not publish artifacts,
  build native binaries, write chain state or pause/unpause contracts.
