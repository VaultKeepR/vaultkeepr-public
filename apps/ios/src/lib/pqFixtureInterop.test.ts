import { describe, expect, it } from "vitest";
import { deriveKeyFromPasswordArgon2, openVaultPayloadOnMobile } from "@vaultkeepr/core";

import cliHybrid from "./__fixtures__/pqHybridPayload.cli.json";
import cliSecp from "./__fixtures__/pqSecp256k1Payload.cli.json";
import extensionHybrid from "./__fixtures__/pqHybridPayload.extension.json";

/**
 * Cross-client check: the payloads committed here were written by another
 * VaultKeepR client, and the app has to open them with its own unlock path.
 * The extension copy comes from the extension popup's own write path
 * (`createVaultPayloadForMobile({ mode: "hybrid-envelope" })`), saved verbatim.
 */
const deriveKey = async (password: string, salt: Uint8Array) =>
  deriveKeyFromPasswordArgon2(password, salt);

async function open(fixture: {
  password: string;
  saltHex: string;
  payload: unknown;
}) {
  return openVaultPayloadOnMobile(
    JSON.stringify({ ...(fixture.payload as object), saltHex: fixture.saltHex }),
    fixture.password,
    fixture.saltHex,
    deriveKey
  );
}

describe("post-quantum fixture interop", () => {
  it("opens a hybrid payload written by the extension popup", async () => {
    const opened = await open(extensionHybrid);

    expect(opened.vault.entries).toHaveLength(1);
    expect(opened.version).toBe(5);
    expect(opened.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(opened.vault.entries[0].url).toBe("https://self-test.vaultkeepr.xyz");
  }, 120000);

  it("opens the hybrid and secp256k1 payloads written by the core / CLI", async () => {
    const hybrid = await open(cliHybrid);
    expect(hybrid.vault.entries).toHaveLength(1);
    expect(hybrid.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");

    const secp = await open(cliSecp);
    expect(secp.vault.entries).toHaveLength(1);
    expect(secp.algorithm).toBe("secp256k1-ecdh-hkdf-sha256-xchacha20poly1305");
  }, 120000);

  it("refuses the extension payload under a different password", async () => {
    await expect(
      openVaultPayloadOnMobile(
        JSON.stringify({ ...(extensionHybrid.payload as object), saltHex: extensionHybrid.saltHex }),
        "not-the-fixture-password",
        extensionHybrid.saltHex,
        deriveKey
      )
    ).rejects.toThrow();
  }, 120000);
});
