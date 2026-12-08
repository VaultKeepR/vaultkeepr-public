import { afterEach, describe, expect, it } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  addEntry,
  createEmptyVault,
  createHybridVaultPayload,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  openVaultPayloadOnMobile,
  serializeVault,
  setPqHybridWriteEnabled
} from "@vaultkeepr/core";
import { decryptPasswordPayload } from "./vault-sync.js";

/**
 * The extension does not open envelopes in its own context: from v3 on it
 * hands the payload to a VaultKeepR tab (`UNLOCK_NEEDS_TAB`) and the web app
 * does the envelope work. So a v5 payload must (a) be refused here with that
 * explicit signal rather than "wrong password", and (b) still open through the
 * shared read path the tab uses. This test plays exactly that payload.
 */
const PASSWORD = "correct horse battery staple";
const salt = generateSaltArgon2();
const saltHex = bytesToHex(salt);
const passwordKey = deriveKeyFromPasswordArgon2(PASSWORD, salt);

const VAULT_JSON = serializeVault(
  addEntry(createEmptyVault(), {
    title: "v5-played-in-extension",
    username: "justin",
    password: "s3cret",
    url: "https://vaultkeepr.xyz"
  })
);

describe("extension hand-off of a v5 hybrid payload", () => {
  afterEach(() => setPqHybridWriteEnabled(null));

  it("flags the tab hand-off instead of reporting a bad password", async () => {
    setPqHybridWriteEnabled(true);
    const { payload } = createHybridVaultPayload(VAULT_JSON, {
      masterMaterial: passwordKey
    });

    await expect(
      decryptPasswordPayload(
        JSON.stringify({ ...payload, salt: saltHex }),
        PASSWORD
      )
    ).rejects.toMatchObject({ needsTab: true });

    await expect(
      decryptPasswordPayload(
        JSON.stringify({ ...payload, salt: saltHex }),
        PASSWORD
      )
    ).rejects.toThrow("UNLOCK_NEEDS_TAB");
  }, 60_000);

  it("opens the very same payload through the shared read path the tab uses", async () => {
    setPqHybridWriteEnabled(true);
    const { payload } = createHybridVaultPayload(VAULT_JSON, {
      masterMaterial: passwordKey
    });

    const unlocked = await openVaultPayloadOnMobile(
      JSON.stringify(payload),
      PASSWORD,
      saltHex,
      async () => passwordKey
    );

    expect(unlocked.version).toBe(5);
    expect(unlocked.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(unlocked.vault.entries.map((entry) => entry.title)).toEqual([
      "v5-played-in-extension"
    ]);
  }, 60_000);
});
