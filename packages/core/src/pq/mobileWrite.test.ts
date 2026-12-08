/**
 * Step 2b: mobile as a hybrid writer.
 *
 * These tests pin the three promises that make the write side safe:
 * - a write never changes the construction of a stored payload on its own;
 * - a hybrid write is impossible while the flag is off, and impossible in a
 *   release or production build whatever the flags say;
 * - the migration is explicit, idempotent, dry-runnable and only reversible
 *   for a bounded window, and it never leaves two envelopes on disk.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2
} from "../kdf-argon2";
import { decryptVault } from "../crypto";
import {
  addEntry,
  createEmptyVault,
  parseVault,
  serializeVault
} from "../vault";
import type { HybridKeyEnvelope, VaultPayload } from "../types";
import {
  ENVELOPE_ALG_HYBRID,
  ENVELOPE_ALG_SECP256K1
} from "../cryptoAgility";
import { PAYLOAD_VERSION_V5 } from "../payloadVersion";
import {
  createVaultPayloadForMobile,
  mobileConstructionOf,
  openVaultPayloadOnMobile,
  rewrapVaultPayloadForMobile,
  type MobileWrittenPayload
} from "./mobileUnlock";
import {
  applyVaultEnvelopeMigration,
  planVaultEnvelopeMigration,
  rollbackVaultEnvelopeMigration
} from "./mobileMigration";
import { isHybridWriteBuildAllowed, setPqHybridWriteEnabled } from "./flags";
import { createHybridVaultPayload } from "./hybridPayload";

const PASSWORD = "correct horse battery staple";
const NEXT_PASSWORD = "a different correct horse";

function seededVault() {
  return addEntry(createEmptyVault(), {
    title: "mobile-write",
    username: "justin",
    password: "s3cret",
    url: "https://vaultkeepr.xyz"
  });
}

const salt = generateSaltArgon2();
const saltHex = bytesToHex(salt);
const passwordKey = deriveKeyFromPasswordArgon2(PASSWORD, salt);
const nextSalt = generateSaltArgon2();
const nextSaltHex = bytesToHex(nextSalt);
const nextPasswordKey = deriveKeyFromPasswordArgon2(NEXT_PASSWORD, nextSalt);

const deriveKey = async () => passwordKey;
const deriveNextKey = async () => nextPasswordKey;

function plaintextOf(
  payload: MobileWrittenPayload,
  masterKey: Uint8Array,
): string {
  return decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version: payload.version,
    },
    masterKey,
    { wipeKeyAfterUse: false },
  ) as string;
}

function titles(payload: MobileWrittenPayload, masterKey: Uint8Array) {
  return parseVault(plaintextOf(payload, masterKey)).entries.map(
    (entry) => entry.title,
  );
}

describe("mobile vault creation", () => {
  afterEach(() => setPqHybridWriteEnabled(null));

  it("keeps the password-key form while the hybrid flag is off", () => {
    const vaultJson = serializeVault(seededVault());
    const written = createVaultPayloadForMobile(vaultJson, passwordKey);

    expect(written.construction).toBe("password-key");
    expect(written.payload.envelope).toBeUndefined();
    expect(written.payload.version).toBe(2);
    expect(titles(written.payload, passwordKey)).toEqual(["mobile-write"]);
  });

  it("seals a new vault with the hybrid envelope when the flag is on", async () => {
    setPqHybridWriteEnabled(true);
    const written = createVaultPayloadForMobile(
      serializeVault(seededVault()),
      passwordKey,
    );

    expect(written.construction).toBe("hybrid-envelope");
    expect(written.payload.version).toBe(PAYLOAD_VERSION_V5);
    expect((written.payload.envelope as HybridKeyEnvelope).alg).toBe(
      ENVELOPE_ALG_HYBRID,
    );
    expect((written.payload.envelope as HybridKeyEnvelope).b.length).toBe(1592);

    // Readable by the very path that wrote it, from the password alone.
    const opened = await openVaultPayloadOnMobile(
      JSON.stringify(written.payload),
      PASSWORD,
      saltHex,
      deriveKey,
    );
    expect(opened.algorithm).toBe(ENVELOPE_ALG_HYBRID);
    expect(opened.vault.entries.map((entry) => entry.title)).toEqual([
      "mobile-write",
    ]);
  }, 60_000);

  it("refuses an explicit hybrid write while the flag is off", () => {
    expect(() =>
      createVaultPayloadForMobile(serializeVault(seededVault()), passwordKey, {
        mode: "hybrid-envelope",
      }),
    ).toThrow(/hybrid writes are disabled/);
  });

  it("still writes the secp256k1 envelope on request", () => {
    const written = createVaultPayloadForMobile(
      serializeVault(seededVault()),
      passwordKey,
      { mode: "secp256k1-envelope" },
    );
    expect(written.construction).toBe("secp256k1-envelope");
    expect(written.payload.version).toBe(2);
    expect(written.payload.envelope?.alg).toBe(ENVELOPE_ALG_SECP256K1);
  });
});

describe("mobile password change (re-wrap)", () => {
  afterEach(() => setPqHybridWriteEnabled(null));

  it("re-wraps a secp256k1 payload in secp256k1 for the new password", async () => {
    const vault = seededVault();
    const initial = createVaultPayloadForMobile(
      serializeVault(vault),
      passwordKey,
      { mode: "secp256k1-envelope" },
    );

    const rewrapped = rewrapVaultPayloadForMobile(
      serializeVault(vault),
      initial.payload,
      nextPasswordKey,
    );

    expect(rewrapped.construction).toBe("secp256k1-envelope");
    const opened = await openVaultPayloadOnMobile(
      JSON.stringify(rewrapped.payload),
      NEXT_PASSWORD,
      nextSaltHex,
      deriveNextKey,
    );
    expect(opened.vault.entries.map((entry) => entry.title)).toEqual([
      "mobile-write",
    ]);
  }, 60_000);

  it("keeps a password-key payload in the password-key form", () => {
    const vault = seededVault();
    const initial = createVaultPayloadForMobile(
      serializeVault(vault),
      passwordKey,
    );
    const rewrapped = rewrapVaultPayloadForMobile(
      serializeVault(vault),
      initial.payload,
      nextPasswordKey,
    );

    expect(rewrapped.construction).toBe("password-key");
    expect(rewrapped.payload.envelope).toBeUndefined();
    expect(titles(rewrapped.payload, nextPasswordKey)).toEqual(["mobile-write"]);
  });

  it("never upgrades a secp256k1 payload on its own, even with the flag on", () => {
    setPqHybridWriteEnabled(true);
    const vault = seededVault();
    const initial = createVaultPayloadForMobile(
      serializeVault(vault),
      passwordKey,
      { mode: "secp256k1-envelope" },
    );

    const rewrapped = rewrapVaultPayloadForMobile(
      serializeVault(vault),
      initial.payload,
      nextPasswordKey,
    );

    expect(rewrapped.construction).toBe("secp256k1-envelope");
    expect(rewrapped.payload.envelope?.alg).toBe(ENVELOPE_ALG_SECP256K1);
  });

  it("rotates the hybrid identity on an explicit hybrid re-wrap", async () => {
    setPqHybridWriteEnabled(true);
    const vault = seededVault();
    const initial = createVaultPayloadForMobile(
      serializeVault(vault),
      passwordKey,
      { mode: "hybrid-envelope" },
    );

    const rewrapped = rewrapVaultPayloadForMobile(
      serializeVault(vault),
      initial.payload,
      nextPasswordKey,
      { mode: "hybrid-envelope" },
    );

    expect(rewrapped.construction).toBe("hybrid-envelope");
    expect((rewrapped.payload as VaultPayload).version).toBe(
      PAYLOAD_VERSION_V5,
    );

    // The new identity opens with the new password key and not with the old.
    const opened = await openVaultPayloadOnMobile(
      JSON.stringify(rewrapped.payload),
      NEXT_PASSWORD,
      nextSaltHex,
      deriveNextKey,
    );
    expect(opened.vault.entries).toHaveLength(1);

    await expect(
      openVaultPayloadOnMobile(
        JSON.stringify(rewrapped.payload),
        PASSWORD,
        saltHex,
        deriveKey,
      ),
    ).rejects.toThrow();
  }, 60_000);

  it("refuses to re-wrap a hybrid payload when the flag is off", () => {
    const hybrid = hybridPayload();
    expect(() =>
      rewrapVaultPayloadForMobile(
        serializeVault(seededVault()),
        hybrid,
        nextPasswordKey,
      ),
    ).toThrow(/hybrid writes are disabled/);
  });
});

describe("release build guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    setPqHybridWriteEnabled(null);
  });

  it("allows the switch in a development or test build", () => {
    expect(isHybridWriteBuildAllowed()).toBe(true);
  });

  it("refuses the switch in a production build, whatever the environment says", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VK_PQ_HYBRID_WRITE", "1");

    expect(isHybridWriteBuildAllowed()).toBe(false);
    // The env variable is not enough any more.
    expect(() =>
      createVaultPayloadForMobile(serializeVault(seededVault()), passwordKey, {
        mode: "hybrid-envelope",
      }),
    ).toThrow(/hybrid writes are disabled/);
    // Nor is the runtime override: it is refused loudly, not ignored.
    expect(() => setPqHybridWriteEnabled(true)).toThrow(
      /release or production build/,
    );
  });
});

function hybridPayload(): VaultPayload {
  setPqHybridWriteEnabled(true);
  try {
    return createHybridVaultPayload(serializeVault(seededVault()), {
      masterMaterial: passwordKey,
    }).payload;
  } finally {
    setPqHybridWriteEnabled(null);
  }
}

describe("envelope migration", () => {
  afterEach(() => setPqHybridWriteEnabled(null));

  it("plans a secp256k1 payload and ignores an already hybrid one", () => {
    const secp = createVaultPayloadForMobile(
      serializeVault(seededVault()),
      passwordKey,
      { mode: "secp256k1-envelope" },
    ).payload;

    expect(planVaultEnvelopeMigration(secp)).toEqual({
      applicable: true,
      from: "secp256k1-envelope",
      to: "hybrid-envelope",
    });
    expect(planVaultEnvelopeMigration(hybridPayload())).toEqual({
      applicable: false,
      from: "hybrid-envelope",
      to: null,
      reason: "already-hybrid",
    });
  });

  it("dry run proves the migration and changes nothing", () => {
    setPqHybridWriteEnabled(true);
    const vaultJson = serializeVault(seededVault());
    const secp = createVaultPayloadForMobile(vaultJson, passwordKey, {
      mode: "secp256k1-envelope",
    }).payload;
    const before = JSON.stringify(secp);

    const result = applyVaultEnvelopeMigration(vaultJson, secp, passwordKey, {
      dryRun: true,
    });

    expect(result.dryRun).toBe(true);
    expect(result.changed).toBe(true);
    expect(result.to).toBe("hybrid-envelope");
    expect((result.payload as VaultPayload).version).toBe(PAYLOAD_VERSION_V5);
    expect(JSON.stringify(secp)).toBe(before);
  });

  it("is idempotent: applying twice produces one hybrid payload", () => {
    setPqHybridWriteEnabled(true);
    const vaultJson = serializeVault(seededVault());
    const secp = createVaultPayloadForMobile(vaultJson, passwordKey, {
      mode: "secp256k1-envelope",
    }).payload;

    const first = applyVaultEnvelopeMigration(vaultJson, secp, passwordKey);
    expect(first.changed).toBe(true);

    const second = applyVaultEnvelopeMigration(
      vaultJson,
      first.payload as VaultPayload,
      passwordKey,
    );
    expect(second.changed).toBe(false);
    expect(second.reason).toBe("already-hybrid");
    expect(second.payload).toBeUndefined();
  });

  it("keeps one envelope only, so nothing weaker sits beside it", () => {
    setPqHybridWriteEnabled(true);
    const vaultJson = serializeVault(seededVault());
    const secp = createVaultPayloadForMobile(vaultJson, passwordKey, {
      mode: "secp256k1-envelope",
    }).payload;

    const migrated = applyVaultEnvelopeMigration(
      vaultJson,
      secp,
      passwordKey,
    ).payload as VaultPayload;

    expect(Object.keys(migrated.envelope).sort()).toEqual(["alg", "b", "v"]);
    expect(JSON.stringify(migrated)).not.toContain("ephemeralPublicKey");
  });

  it("allows a rollback inside the window and refuses it after", () => {
    setPqHybridWriteEnabled(true);
    const vaultJson = serializeVault(seededVault());
    const secp = createVaultPayloadForMobile(vaultJson, passwordKey, {
      mode: "secp256k1-envelope",
    }).payload;
    const now = new Date("2026-12-03T12:00:00.000Z");

    const result = applyVaultEnvelopeMigration(vaultJson, secp, passwordKey, {
      now,
      rollbackWindowMs: 15 * 60 * 1000,
    });
    expect(result.rollback?.expiresAt).toBe("2026-12-03T12:15:00.000Z");

    const restored = rollbackVaultEnvelopeMigration(
      result.rollback!,
      new Date("2026-12-03T12:14:59.000Z"),
    );
    expect(JSON.stringify(restored)).toBe(JSON.stringify(secp));

    expect(() =>
      rollbackVaultEnvelopeMigration(
        result.rollback!,
        new Date("2026-12-03T12:15:01.000Z"),
      ),
    ).toThrow(/rollback window expired/);
  });

  it("refuses to migrate while the write flag is off", () => {
    const vaultJson = serializeVault(seededVault());
    const secp = createVaultPayloadForMobile(vaultJson, passwordKey, {
      mode: "secp256k1-envelope",
    }).payload;

    expect(() =>
      applyVaultEnvelopeMigration(vaultJson, secp, passwordKey),
    ).toThrow(/hybrid writes are disabled/);
  });

  it("names the construction of any stored payload", () => {
    expect(
      mobileConstructionOf(
        createVaultPayloadForMobile(serializeVault(seededVault()), passwordKey)
          .payload,
      ),
    ).toBe("password-key");
    expect(mobileConstructionOf(hybridPayload())).toBe("hybrid-envelope");
    expect(() => mobileConstructionOf(null)).toThrow(/nothing to inspect/);
  });
});
