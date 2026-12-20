# @vaultkeepr/fragmented-server

Server-side pieces for VaultKeepR fragmented recovery: the manifest store and
the framework-neutral setup handler for `POST /api/fragmented/setup`.

## Entry points

- `updateFragmentedStore(lookupIdHash, manifest)` serializes writes in one
  Node process, re-reads the file under the lock, rejects strictly older
  versions for the same key, and writes atomically through a unique temporary
  file and rename.
- `getFragmentedStore()` returns the in-memory view of the manifest file.
- `FragmentedStoreLoadError` and `FragmentedStoreBusyError` expose read/decode
  and lock-timeout failures.
- `POST(request)` and `OPTIONS(request)` use the standard Web `Request` and
  `Response` APIs so they can be called from a Node HTTP adapter or mounted as
  a Next.js route handler. The handler verifies the request signature,
  uploads only ciphertext blobs to the configured IPFS node, and persists
  only CIDs and manifest metadata.
- `createFragmentedSetupHandler({ verifyPasskey })` builds the same `POST` and
  `OPTIONS` handlers with a host-supplied verifier for passkey-marked direct
  setup signatures. The default exports do not configure a verifier and reject
  passkey-marked requests with `403`.

## Configuration

- `VAULT_CID_STORE_DIR`: directory holding `fragmented-manifests.json`
  (defaults to `./data`).
- `IPFS_API_URL`: IPFS HTTP API endpoint used for `/api/v0/add?pin=true`
  (defaults to `http://127.0.0.1:5001`).
- `VK_REQUIRE_AA_AUTH=1`: requires the account-abstraction owner path for
  setup signatures, except for the autosave delegation path.
- `TRUSTED_PROXY_IPS`: optional comma-separated proxies allowed to supply
  `X-Forwarded-For`.

## Host-supplied passkey verification

A direct setup signature may mark a PRF-derived passkey proof with
`authType: "passkey-ecdsa"` and place the proof in `signature`, matching the
request convention used by the other VaultKeepR endpoints. The package does
not implement passkey recovery, binding storage, registration, or anti-squat
state. It passes the host verifier only the validated request values:

- `walletAddress`: the normalized lower-case account address from the request;
- `message`: exactly `VaultKeepR Fragmented Setup:${walletAddress}`;
- `signature`: the trimmed proof from the request.

The host verifier must return exactly `true` for a valid proof bound to that
identity and message. Missing verifier configuration, `false`, any other
return value, a synchronous throw, or a rejected promise rejects the request
with `403`. There is no fallback to the ordinary EOA, AA owner, or delegation
paths. Legacy `0xpasskey` prefixed signatures are rejected without calling the
verifier. Passkey-marked requests are also rejected when `ownerAddress` is
present or when `VK_REQUIRE_AA_AUTH=1`; the delegation path is unchanged.

Mount the factory from the normal host entry point and adapt the host's
existing verifier:

```ts
import { createFragmentedSetupHandler } from "@vaultkeepr/fragmented-server";

const setup = createFragmentedSetupHandler({
  verifyPasskey: async ({ walletAddress, message, signature }) => {
    const result = await hostPasskeyVerifier.verify({
      walletAddress,
      message,
      signature
    });
    return result.ok === true;
  }
});

export const POST = setup.POST;
export const OPTIONS = setup.OPTIONS;
```

The host verifier owns the cryptographic check and the persistent identity
binding, including its first-use and anti-squat policy. The package's tests
use a synthetic verifier only; real host wiring and authenticator behavior
must be verified by the host application.

## Zero-knowledge boundary

The request handler never writes the encrypted vault or encrypted fragments to
the manifest file: they are uploaded to IPFS and only their CIDs are stored.
The manifest fields are metadata only (`version`, `lookupIdHash`, `vaultCid`,
`threshold`, `total`, `partCids`, `updatedAt`).

## Single-process limit

The store mutex protects writes inside **one** Node process only. The
critical section is synchronous (file read, version check, atomic write) and
the mutex serializes callers in the same process. With a second writer
process, updates are lost in an unbounded way: observations with two
concurrent writer processes showed 65 to 149 lost updates out of 300, varying
between runs. That range is an observation, not a guarantee.

Any deployment that adds a second writer process must revisit this design and
introduce an inter-process mechanism: a second service instance, cluster mode
or PM2 cluster, replicated containers sharing a volume, serverless or edge
functions, blue-green overlap or rolling restarts, a development server
running beside production, or replication of the manifest file.

The production deployment mode of any host application is outside this
package and has not been verified here.

## Test coverage limits

The exhaustive mutex sequence enumeration is bounded (length 7, at most 4
parties). It covers FIFO order, timeout, mutual exclusion, timer hygiene,
exact `holderCount`, and error type for the enumerated space; deeper
interleavings beyond that bound are not covered by exhaustive enumeration.
The targeted tests cover deep timeouts and multi-waiter cases. A mutation
analysis of the implementation left six mutation survivors in that depth
range (reset of `tail` at holders 4/5, skipped `clearTimeout`, generic timeout
error, halved delay, and `holderCount + 1` from 5 parties); test expansion was
stopped by owner decision. Functional tests pass, but those mutation
survivors remain an accepted coverage limit.
Passkey tests cover the host-verifier contract, request and identity binding,
missing/invalid/erroring verifiers, legacy marker rejection, and regressions
for ordinary and delegated signatures with a synthetic verifier. They do not
cover a real host verifier, WebAuthn authenticator, or host binding store.

## Build and test

```bash
pnpm --filter @vaultkeepr/fragmented-server build
pnpm --filter @vaultkeepr/fragmented-server test
```
