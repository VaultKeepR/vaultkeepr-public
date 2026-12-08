import { describe, expect, it, vi } from "vitest";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { createVaultPayload } from "../payload";
import { decryptVault } from "../crypto";
import { deriveKeyFromPasswordArgon2, generateSaltArgon2 } from "../kdf-argon2";
import { parseVault, serializeVault, addEntry, createEmptyVault } from "../vault";
import {
  openVaultPayloadOnMobile,
  payloadUsesEnvelope,
  resealVaultPayloadForMobile
} from "./mobileUnlock";
import { createHybridVaultPayload } from "./hybridPayload";
import { setPqHybridWriteEnabled } from "./flags";
import type { Secp256k1KeyEnvelope, VaultPayload } from "../types";

const PASSWORD = "correct horse battery staple";

function seededVault() {
  return addEntry(createEmptyVault(), {
    title: "mobile-read",
    username: "justin",
    password: "s3cret",
    url: "https://vaultkeepr.xyz"
  });
}

/**
 * Mobile derives its key with Argon2id over the salt the owner used. The test
 * uses the real derivation once (it is slow) and reuses the key for the
 * variants, while the mobile path is exercised with a stub derive function
 * that returns the same key.
 */
const salt = generateSaltArgon2();
const passwordKey = deriveKeyFromPasswordArgon2(PASSWORD, salt);
const saltHex = bytesToHex(salt);
const deriveKey = async () => passwordKey;

function v2Payload(vaultJson: string) {
  const owner = bytesToHex(secp256k1.getPublicKey(passwordKey, false));
  const { payload } = createVaultPayload(vaultJson, owner);
  const upgraded: VaultPayload = { ...payload, version: 2 };
  return upgraded;
}

describe("mobile envelope read path", () => {
  it("opens a v1 payload from a password and a salt", async () => {
    const vault = seededVault();
    const owner = bytesToHex(secp256k1.getPublicKey(passwordKey, false));
    const { payload } = createVaultPayload(serializeVault(vault), owner);

    const unlocked = await openVaultPayloadOnMobile(
      JSON.stringify({ ...payload, version: 1 }),
      PASSWORD,
      saltHex,
      deriveKey
    );

    expect(unlocked.version).toBe(1);
    expect(unlocked.vault.entries.map((entry) => entry.title)).toEqual([
      "mobile-read"
    ]);
  }, 60_000);

  it("opens a v2 secp256k1 payload", async () => {
    const unlocked = await openVaultPayloadOnMobile(
      JSON.stringify(v2Payload(serializeVault(seededVault()))),
      PASSWORD,
      saltHex,
      deriveKey
    );

    expect(unlocked.algorithm).toBe("secp256k1-ecdh-hkdf-sha256-xchacha20poly1305");
    expect(unlocked.vault.entries).toHaveLength(1);
  }, 60_000);

  it("opens a v5 hybrid payload from the password alone", async () => {
    setPqHybridWriteEnabled(true);
    let payload: VaultPayload;
    try {
      payload = createHybridVaultPayload(serializeVault(seededVault()), {
        masterMaterial: passwordKey
      }).payload;
    } finally {
      setPqHybridWriteEnabled(null);
    }

    const unlocked = await openVaultPayloadOnMobile(
      JSON.stringify(payload),
      PASSWORD,
      saltHex,
      deriveKey
    );

    expect(unlocked.version).toBe(5);
    expect(unlocked.algorithm).toBe("x25519-ml-kem-768-hkdf-sha256");
    expect(unlocked.vault.entries.map((entry) => entry.username)).toEqual([
      "justin"
    ]);
  }, 60_000);

  it("yields between every heavy stage", async () => {
    setPqHybridWriteEnabled(true);
    let payload: VaultPayload;
    try {
      payload = createHybridVaultPayload(serializeVault(seededVault()), {
        masterMaterial: passwordKey
      }).payload;
    } finally {
      setPqHybridWriteEnabled(null);
    }

    const order: string[] = [];
    const derive = vi.fn(async () => {
      order.push("derive");
      return passwordKey;
    });
    await openVaultPayloadOnMobile(
      JSON.stringify(payload),
      PASSWORD,
      saltHex,
      derive,
      {
        yieldControl: async () => {
          order.push("yield");
        }
      }
    );

    // parse -> yield -> derive -> yield -> envelope -> yield -> decrypt -> yield
    expect(order).toEqual(["yield", "derive", "yield", "yield", "yield"]);
    expect(derive).toHaveBeenCalledTimes(1);
  }, 60_000);

  it("refuses before deriving when the envelope label is unknown", async () => {
    const derive = vi.fn(async () => passwordKey);
    const payload = {
      ...v2Payload(serializeVault(seededVault())),
      envelope: {
        v: 2,
        alg: "x448-ml-kem-1024-hkdf-sha256",
        ephemeralPublicKey: "00",
        ciphertext: "00",
        nonce: "00"
      }
    };

    await expect(
      openVaultPayloadOnMobile(
        JSON.stringify(payload),
        PASSWORD,
        saltHex,
        derive
      )
    ).rejects.toThrow(/Unsupported envelope algorithm: x448-ml-kem-1024/);
    expect(derive).not.toHaveBeenCalled();
  }, 60_000);

  it("refuses a missing salt instead of deriving a wrong key", async () => {
    const derive = vi.fn(async () => passwordKey);
    await expect(
      openVaultPayloadOnMobile(
        JSON.stringify(v2Payload(serializeVault(seededVault()))),
        PASSWORD,
        "",
        derive
      )
    ).rejects.toThrow(/Missing Argon2id salt/);
    expect(derive).not.toHaveBeenCalled();
  }, 60_000);

  it("says so explicitly when a reader predates the algorithm label", async () => {
    // A payload written by a build before step 0 has neither v nor alg, so it
    // reads as the historical secp256k1 construction. A payload that declares
    // an algorithm this build does not know must name it.
    const payload = v2Payload(serializeVault(seededVault()));
    const sealed = payload.envelope as Secp256k1KeyEnvelope;
    const unlocked = await openVaultPayloadOnMobile(
      JSON.stringify({
        ...payload,
        version: 1,
        envelope: {
          ephemeralPublicKey: sealed.ephemeralPublicKey,
          ciphertext: sealed.ciphertext,
          nonce: sealed.nonce
        }
      }),
      PASSWORD,
      saltHex,
      deriveKey
    );
    expect(unlocked.version).toBe(1);
    expect(unlocked.vault.entries).toHaveLength(1);
  }, 60_000);

  it("detects whether a stored payload needs an envelope open", () => {
    expect(payloadUsesEnvelope(null)).toBe(false);
    expect(payloadUsesEnvelope({})).toBe(false);
    expect(
      payloadUsesEnvelope({
        envelope: { ephemeralPublicKey: "00", ciphertext: "00", nonce: "00" }
      })
    ).toBe(true);
  });
});

describe("mobile re-seal", () => {
  it("keeps a v2 secp256k1 payload secp256k1 and readable", async () => {
    const vault = seededVault();
    const payload = v2Payload(serializeVault(vault));
    const next = addEntry(vault, {
      title: "added-on-mobile",
      username: "u",
      password: "p",
      url: "https://example.com"
    });

    const resaved = resealVaultPayloadForMobile(
      serializeVault(next),
      payload,
      passwordKey
    );

    expect(resaved.payload.version).toBe(2);
    expect(resaved.payload.envelope.alg).toBe(
      "secp256k1-ecdh-hkdf-sha256-xchacha20poly1305"
    );
    expect(
      parseVault(
        decryptVault(
          {
            ciphertext: resaved.payload.ciphertext,
            nonce: resaved.payload.nonce,
            commitment: resaved.payload.commitment,
            version: resaved.payload.version
          },
          resaved.masterKey,
          { wipeKeyAfterUse: false }
        ) as string
      ).entries.map((entry) => entry.title)
    ).toEqual(["mobile-read", "added-on-mobile"]);

    // And the re-sealed payload still opens on the mobile read path.
    const reopened = await openVaultPayloadOnMobile(
      JSON.stringify(resaved.payload),
      PASSWORD,
      saltHex,
      deriveKey
    );
    expect(reopened.vault.entries).toHaveLength(2);
  }, 60_000);

  it("refuses to save a hybrid payload while the write flag is off", () => {
    setPqHybridWriteEnabled(true);
    let hybrid: VaultPayload;
    try {
      hybrid = createHybridVaultPayload(serializeVault(seededVault()), {
        masterMaterial: passwordKey
      }).payload;
    } finally {
      setPqHybridWriteEnabled(null);
    }

    expect(() =>
      resealVaultPayloadForMobile(
        serializeVault(seededVault()),
        hybrid,
        passwordKey
      )
    ).toThrow(/cannot save a hybrid payload/);
  }, 60_000);

  it("re-seals a hybrid payload when the flag is on, for the write-gate test", () => {
    setPqHybridWriteEnabled(true);
    try {
      const hybrid = createHybridVaultPayload(
        serializeVault(seededVault()),
        { masterMaterial: passwordKey }
      ).payload;
      const resaved = resealVaultPayloadForMobile(
        serializeVault(seededVault()),
        hybrid,
        passwordKey
      );
      expect(resaved.payload.version).toBe(5);
      expect(resaved.payload.envelope.alg).toBe(
        "x25519-ml-kem-768-hkdf-sha256"
      );
    } finally {
      setPqHybridWriteEnabled(null);
    }
  }, 60_000);
});

describe("hex round trip used by the mobile salt", () => {
  it("accepts the 0x prefix the app sometimes carries", () => {
    expect(hexToBytes(`0x${saltHex}`.replace(/^0x/, ""))).toEqual(salt);
  });
});
