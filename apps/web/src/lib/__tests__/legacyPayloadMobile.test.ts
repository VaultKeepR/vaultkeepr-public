import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  createEmptyVault,
  createEntry,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  serializeVault,
  PAYLOAD_VERSION_CURRENT,
} from "@vaultkeepr/core";
import {
  armLegacy,
  decryptFromBundle,
  deriveClaimPrivateKey,
  envelopeCidFor,
  parseEnvelopeBundleJson,
} from "@vaultkeepr/legacy";
import { openLegacyVaultPayload } from "../legacyPart";

describe("mobile/extension-style legacy envelope opens the synced payload on web claim", () => {
  it("uses the stable vault secret key as masterKey and as vaultSecretKey and opens a V4 payload", async () => {
    const owner = privateKeyToAccount(generatePrivateKey());
    const heir = privateKeyToAccount(generatePrivateKey());
    const vaultSecretKey = "ef".repeat(32);
    const vaultCid = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
    let uploadedBundle = "";

    const armed = await armLegacy({
      ownerAddress: owner.address,
      masterKey: vaultSecretKey,
      vaultSecretKey,
      vaultCid,
      delayDays: 30,
      gracePeriodDays: 7,
      beneficiaries: [{ label: "Heir", address: heir.address }],
      upload: async (bundle) => {
        uploadedBundle = bundle;
        return envelopeCidFor(bundle);
      },
      register: async () => ("0x" + "a".repeat(64)) as `0x${string}`,
    });

    const payload = decryptFromBundle(
      deriveClaimPrivateKey(armed.claims[0].secret),
      heir.address as Address,
      parseEnvelopeBundleJson(uploadedBundle)
    );
    expect(payload.vaultSecretKey).toBe(vaultSecretKey);
    expect(payload.masterKey).toBe(vaultSecretKey);

    const vault = createEmptyVault();
    vault.secretKey = vaultSecretKey;
    vault.entries.push(
      createEntry({
        url: "https://mail.example",
        username: "alice",
        password: "synthetic-password",
        folder: "identifiants",
      })
    );
    const salt = generateSaltArgon2();
    const key = deriveKeyFromPasswordArgon2(vaultSecretKey, salt);
    const encrypted = encryptVault(serializeVault(vault), key, { wipeKeyAfterUse: false });
    const rawPayload = JSON.stringify({
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      salt: bytesToHex(salt),
      commitment: encrypted.commitment,
      version: PAYLOAD_VERSION_CURRENT,
      updatedAt: Date.now(),
    });

    const opened = await openLegacyVaultPayload(payload, rawPayload);
    expect(opened.entries).toHaveLength(1);
    expect(opened.entries[0].username).toBe("alice");
  });
});
