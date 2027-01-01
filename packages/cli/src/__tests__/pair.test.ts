import { open, stat } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  buildPairPayload,
  derivePairSecret,
  encryptForPair,
  parsePairUri
} from "@vaultkeepr/core";
import { newPairKeypair, openPairPayload, pairUri } from "../transport";
import { identityFromPairPayload, loadIdentity, saveIdentity } from "../identity";
import { fakeVault, tempPaths } from "./helpers";

describe("pairing", () => {
  it("round-trips a sealed PairPayload between the phone and the CLI key", async () => {
    const phone = newPairKeypair();
    const cli = newPairKeypair();
    const payload = buildPairPayload(
      fakeVault(),
      "master-password-from-phone",
      "password",
      "0xwallet",
      "LICENSE-0000",
      "0xsecretkey"
    );
    const secret = derivePairSecret(phone.privateKey, cli.publicKeyHex);
    const sealed = encryptForPair(JSON.stringify(payload), secret);

    const opened = openPairPayload(
      {
        completed: true,
        sourcePublicKeyHex: phone.publicKeyHex,
        encryptedPayload: sealed
      },
      cli
    );

    expect(opened.version).toBe(1);
    expect(opened.masterPassword).toBe("master-password-from-phone");
    expect(opened.secretKey).toBe("0xsecretkey");
    expect(opened.authType).toBe("password");
  });

  it("refuses a payload sealed for another session key", async () => {
    const phone = newPairKeypair();
    const cli = newPairKeypair();
    const other = newPairKeypair();
    const secret = derivePairSecret(phone.privateKey, other.publicKeyHex);
    const sealed = encryptForPair(
      JSON.stringify(buildPairPayload(fakeVault(), "pw", "password")),
      secret
    );

    expect(() =>
      openPairPayload(
        { completed: true, sourcePublicKeyHex: phone.publicKeyHex, encryptedPayload: sealed },
        cli
      )
    ).toThrow();
  });

  it("renders and parses the vk-pair URI", () => {
    const keypair = newPairKeypair();
    const uri = pairUri("session-abcdef123456", keypair.publicKeyHex);
    const parsed = parsePairUri(uri);
    expect(parsed).not.toBeNull();
    expect(parsed?.sessionId).toBe("session-abcdef123456");
    expect(parsed?.publicKeyHex).toBe(keypair.publicKeyHex);
  });

  it("derives the stored address from the account key, never from the payload", async () => {
    const identity = await identityFromPairPayload(
      buildPairPayload(fakeVault(), "test-vault-password", "password", "0xnottheaddress"),
      { apiBase: "https://app.example.test", deviceName: "test", pairedAt: 1 }
    );
    expect(identity.address).toMatch(/^0x[0-9a-f]{40}$/);
    expect(identity.address).not.toBe("0xnottheaddress");
    expect(identity.apiBase).toBe("https://app.example.test");
  });

  it("stores the identity in a 700 directory with a 600 file", async () => {
    const paths = await tempPaths();
    const identity = await identityFromPairPayload(
      buildPairPayload(fakeVault(), "test-vault-password", "password"),
      { apiBase: "https://app.example.test", deviceName: "test" }
    );
    await saveIdentity(paths.identityPath, identity);

    expect((await stat(paths.dir)).mode & 0o777).toBe(0o700);
    const handle = await open(paths.identityPath, "r");
    let raw: string;
    try {
      expect((await handle.stat()).mode & 0o777).toBe(0o600);
      raw = await handle.readFile("utf8");
    } finally {
      await handle.close();
    }
    expect(raw).not.toContain("test-vault-password");
    expect(JSON.parse(raw).version).toBe(2);
    expect(JSON.parse(raw).secretStorage.kind).toBe("passphrase");
    const loaded = await loadIdentity(paths.identityPath);
    expect(loaded?.address).toBe(identity.address);
    expect(loaded?.masterPassword).toBe("test-vault-password");
  });

  it("rejects an identity file that lost the address", async () => {
    const paths = await tempPaths();
    await saveIdentity(paths.identityPath, { ...(await fakeIdentityFile()), address: "" });
    await expect(loadIdentity(paths.identityPath)).rejects.toThrow(/invalid identity file/);
  });
});

async function fakeIdentityFile() {
  return await identityFromPairPayload(
    buildPairPayload(fakeVault(), "test-vault-password", "password"),
    { apiBase: "https://app.example.test", deviceName: "test" }
  );
}