# @vaultkeepr/legacy

Digital inheritance (Premium) for VaultKeepR: time-locked legacy to up to 5 beneficiaries, each designated by an email address or an account identifier, backed by the `VaultKeeperLegacy` contract on Base L2. An encrypted envelope is prepared for each beneficiary (ECIES: secp256k1 + HKDF + XChaCha20-Poly1305). The contract keeps a reference and the delays; the encrypted envelope is stored off the blockchain.

## Install

```bash
npm install @vaultkeepr/legacy
```

Requires `@vaultkeepr/core`, `@vaultkeepr/ipfs`, `@vaultkeepr/logger`, `@vaultkeepr/premium`.

## Usage

```ts
import { checkIncomingLegacy, claimLegacy, getLegacyStatus, revokeLegacy, setupLegacy } from "@vaultkeepr/legacy";

// Owner: register time-locked inheritance (delay + grace period in days)
const { envelopeCid, txHash } = await setupLegacy(smartAccount, ownerPrivateKey, {
  beneficiaries,      // validated list (validateBeneficiaryList)
  masterKey,          // sealed into per-beneficiary encrypted envelopes
  vaultCid,           // encrypted vault location
  delayDays: 30,
  gracePeriodDays: 7,
}, ipfsAdapter);

// Owner: heartbeat keeps it dormant; status shows remaining time
const status = await getLegacyStatus(ownerAddress);
await revokeLegacy(smartAccount);

// Beneficiary: check, then claim after the deadline
const incoming = await checkIncomingLegacy(ownerAddress, beneficiaryAddress);
if (incoming?.isClaimable) {
  const { masterKey, vaultCid } = await claimLegacy(
    beneficiarySmartAccount, beneficiaryPrivateKey, ownerAddress, ipfsAdapter,
  );
}
```

Modules: `legacy.ts` (contract actions), `beneficiary.ts` / `beneficiaryMeta.ts` (beneficiary records), `heartbeat.ts` (`computeHeartbeatStatus`, proof-of-life that resets the timer), `envelope.ts` + `contract.ts` (ECIES envelope bindings).

## Security notes

The deadline is time-locked on-chain; owner heartbeats push it forward. An encrypted envelope is prepared for each beneficiary; the contract keeps a reference and the delays, and the encrypted envelope is stored off the blockchain. A beneficiary can claim with their registered account or with the link received by email; depending on how the beneficiary is designated, network fees may remain the beneficiary's responsibility. Plaintext never crosses a network boundary.

Repository: [VaultKeepR/vaultkeepr-public](https://github.com/VaultKeepR/vaultkeepr-public) · Site: [vaultkeepr.xyz](https://vaultkeepr.xyz)

MIT licensed.