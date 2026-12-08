/**
 * Interoperability matrix, written side.
 *
 * Every client writes through core, so "writer" means the entry point it calls:
 * - web, extension and CLI: `createHybridVaultPayload` (their own envelope and
 *   payload code is core's);
 * - mobile (iOS, Android): `createVaultPayloadForMobile` with the hybrid mode.
 *
 * Every client also reads through core:
 * - web, extension and CLI: `openVaultPayloadMasterKey` / `openKeyEnvelope`;
 * - mobile: `openVaultPayloadOnMobile`, which adds the Argon2id derivation.
 *
 * This file runs the whole cross product so a change in one client's entry
 * point cannot silently break another's.
 */
import { afterEach, describe, expect, it } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import {
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
} from "../kdf-argon2";
import { decryptVault } from "../crypto";
import { addEntry, createEmptyVault, parseVault, serializeVault } from "../vault";
import { parseVaultPayload } from "../payload";
import type { VaultPayload } from "../types";
import { createHybridVaultPayload } from "./hybridPayload";
import { openKeyEnvelope } from "./unlock";
import {
  createVaultPayloadForMobile,
  openVaultPayloadOnMobile,
  rewrapVaultPayloadForMobile,
} from "./mobileUnlock";
import { setPqHybridWriteEnabled } from "./flags";
import { ENVELOPE_ALG_HYBRID } from "../cryptoAgility";
import { PAYLOAD_VERSION_V5 } from "../payloadVersion";

const PASSWORD = "matrix password";
const salt = generateSaltArgon2();
const saltHex = bytesToHex(salt);
const passwordKey = deriveKeyFromPasswordArgon2(PASSWORD, salt);
const deriveKey = async () => passwordKey;

function seededVault() {
  return addEntry(createEmptyVault(), {
    title: "interop",
    username: "justin",
    password: "s3cret",
    url: "https://vaultkeepr.xyz",
  });
}

const vaultJson = serializeVault(seededVault());

type Writer = { client: string; write: () => VaultPayload };

const writers: Writer[] = [
  {
    client: "web",
    write: () =>
      createHybridVaultPayload(vaultJson, { masterMaterial: passwordKey }).payload,
  },
  {
    client: "extension",
    write: () =>
      createHybridVaultPayload(vaultJson, { masterMaterial: passwordKey }).payload,
  },
  {
    client: "cli",
    write: () =>
      createHybridVaultPayload(vaultJson, { masterMaterial: passwordKey }).payload,
  },
  {
    client: "ios",
    write: () =>
      createVaultPayloadForMobile(vaultJson, passwordKey, {
        mode: "hybrid-envelope",
      }).payload as VaultPayload,
  },
  {
    client: "android",
    write: () =>
      createVaultPayloadForMobile(vaultJson, passwordKey, {
        mode: "hybrid-envelope",
      }).payload as VaultPayload,
  },
];

function entryTitles(vault: ReturnType<typeof parseVault>) {
  return vault.entries.map((entry) => entry.title);
}

afterEach(() => setPqHybridWriteEnabled(null));

describe("hybrid payload interop matrix", () => {
  for (const writer of writers) {
    describe(`written by ${writer.client}`, () => {
      it("reads on web, extension and CLI through the shared open path", () => {
        setPqHybridWriteEnabled(true);
        const payload = writer.write();

        const parsed = parseVaultPayload(JSON.stringify(payload));
        expect(parsed.version).toBe(PAYLOAD_VERSION_V5);

        const masterKey = openKeyEnvelope(parsed.envelope, {
          hybridMasterMaterial: passwordKey,
        });
        const plaintext = decryptVault(
          {
            ciphertext: parsed.ciphertext,
            nonce: parsed.nonce,
            commitment: parsed.commitment,
            version: parsed.version,
          },
          masterKey,
          { wipeKeyAfterUse: false },
        ) as string;
        expect(entryTitles(parseVault(plaintext))).toEqual(["interop"]);
      });

      it("reads on mobile from the password alone", async () => {
        setPqHybridWriteEnabled(true);
        const payload = writer.write();

        const opened = await openVaultPayloadOnMobile(
          JSON.stringify(payload),
          PASSWORD,
          saltHex,
          deriveKey,
        );
        expect(opened.algorithm).toBe(ENVELOPE_ALG_HYBRID);
        expect(opened.vault.entries.map((entry) => entry.title)).toEqual([
          "interop",
        ]);
      }, 60_000);

      it("survives a password change on mobile", async () => {
        setPqHybridWriteEnabled(true);
        const payload = writer.write();
        const nextSalt = generateSaltArgon2();
        const nextKey = deriveKeyFromPasswordArgon2("next matrix password", nextSalt);

        const rewrapped = rewrapVaultPayloadForMobile(vaultJson, payload, nextKey, {
          mode: "hybrid-envelope",
        });

        const opened = await openVaultPayloadOnMobile(
          JSON.stringify(rewrapped.payload),
          "next matrix password",
          bytesToHex(nextSalt),
          async () => nextKey,
        );
        expect(opened.vault.entries).toHaveLength(1);
      }, 60_000);
    });
  }
});

describe("readers that predate the hybrid envelope", () => {
  it("refuse it explicitly instead of running secp256k1 on it", () => {
    setPqHybridWriteEnabled(true);
    const payload = writers[0].write();
    const secp256k1PrivateKeyHex = bytesToHex(
      secp256k1.utils.randomSecretKey(),
    );

    expect(() =>
      openKeyEnvelope(payload.envelope, { secp256k1PrivateKeyHex }),
    ).toThrow(/Missing hybrid key material/);
  });

  it("refuse an unknown algorithm before any key agreement", () => {
    setPqHybridWriteEnabled(true);
    const payload = writers[0].write();
    const tampered = {
      ...payload,
      envelope: { ...payload.envelope, alg: "x448-ml-kem-1024-hkdf-sha256" },
    };

    expect(() =>
      openKeyEnvelope(tampered.envelope as typeof payload.envelope, {
        hybridMasterMaterial: passwordKey,
      }),
    ).toThrow(/Unsupported envelope algorithm: x448-ml-kem-1024/);
  });

  it("refuse a v5 payload whose envelope is not hybrid", () => {
    setPqHybridWriteEnabled(true);
    const payload = writers[0].write();
    const mobile = createVaultPayloadForMobile(vaultJson, passwordKey, {
      mode: "secp256k1-envelope",
    }).payload;

    expect(() =>
      parseVaultPayload(
        JSON.stringify({ ...payload, envelope: mobile.envelope }),
      ),
    ).toThrow(/v5 requires a hybrid envelope/);
  });
});
