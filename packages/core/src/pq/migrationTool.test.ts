import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  addEntry,
  createEmptyVault,
  serializeVault,
} from "../vault";
import { deriveKeyFromPasswordArgon2, generateSaltArgon2 } from "../kdf-argon2";
import {
  createVaultPayloadForMobile,
  openVaultPayloadOnMobile,
} from "./mobileUnlock";
import { isPqHybridWriteEnabled, setPqHybridWriteEnabled } from "./flags";
import {
  MIGRATION_BACKUP_FORMAT,
  applyRealVaultMigration,
  confirmationToken,
  dryRunRealVaultMigration,
  migrationLog,
  planRealVaultMigration,
  rollbackRealVaultMigration,
  rollbackWithinWindow,
  withDevHybridWriteFlag,
} from "./migrationTool";
import { MIGRATION_ROLLBACK_WINDOW_MS } from "./mobileMigration";

const PASSWORD = "pq-migration-tool-test-password";
const HOST = "app.vaultkeepr.xyz";
const DEV_KEY = "__DEV__";

async function fixture() {
  const salt = generateSaltArgon2();
  const passwordKey = await deriveKeyFromPasswordArgon2(PASSWORD, salt);
  const vault = addEntry(createEmptyVault(), {
    type: "login",
    title: "Site",
    username: "user",
    password: "s3cret-value",
  } as never);
  const vaultJson = serializeVault(vault);
  const written = createVaultPayloadForMobile(vaultJson, passwordKey, {
    mode: "secp256k1-envelope",
  });
  const stored = { ...written.payload, saltHex: bytesToHex(salt) };
  const payloadJson = JSON.stringify(stored);
  return { salt, passwordKey, vaultJson, payloadJson, stored };
}

function applyInput(
  over: Partial<Parameters<typeof applyRealVaultMigration>[0]> = {},
): Parameters<typeof applyRealVaultMigration>[0] {
  return {
    payloadJson: "",
    vaultJson: "",
    passwordKey: new Uint8Array(32),
    backendHost: HOST,
    typedConfirmation: confirmationToken(HOST),
    expected: { cid: "bafy-old", updatedAt: 100 },
    current: { cid: "bafy-old", updatedAt: 100 },
    backupPersisted: true,
    backupPayloadJson: "",
    ...over,
  } as Parameters<typeof applyRealVaultMigration>[0];
}

describe("pq migration tool", () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>)[DEV_KEY] = true;
    setPqHybridWriteEnabled(null);
  });
  afterEach(() => {
    setPqHybridWriteEnabled(null);
    delete (globalThis as Record<string, unknown>)[DEV_KEY];
  });

  it("plans a legacy payload and reports it as already hybrid once migrated", async () => {
    const { payloadJson, vaultJson, passwordKey } = await fixture();
    const plan = planRealVaultMigration(payloadJson);
    expect(plan.plan.applicable).toBe(true);
    expect(plan.plan.from).toBe("secp256k1-envelope");
    expect(plan.facts.payloadVersion).toBe(2);
    expect(plan.facts.construction).toBe("secp256k1-envelope");

    const dry = await dryRunRealVaultMigration(payloadJson, vaultJson, passwordKey);
    expect(dry.ok, dry.reason).toBe(true);
    expect(dry.entries).toBe(1);

    const migrated = planRealVaultMigration(dry.candidatePayloadJson!);
    expect(migrated.plan.applicable).toBe(false);
    expect(migrated.plan.reason).toBe("already-hybrid");
    expect(migrated.facts.construction).toBe("hybrid-envelope");
  });

  it("dry run opens the result in memory and writes nothing", async () => {
    const { payloadJson, vaultJson, passwordKey } = await fixture();
    const before = payloadJson;
    const outcome = await dryRunRealVaultMigration(payloadJson, vaultJson, passwordKey);
    expect(outcome.ok).toBe(true);
    expect(outcome.candidatePayloadJson).toBeDefined();
    expect(outcome.payloadBytes).toBeGreaterThan(0);
    expect(payloadJson).toBe(before);
    // The flag must be restored after the dry run.
    expect(isPqHybridWriteEnabled()).toBe(false);
  });

  it("applies only with a persisted backup, the right confirmation, and an unmoved pointer", async () => {
    const { payloadJson, vaultJson, passwordKey } = await fixture();
    const base = applyInput({ payloadJson, vaultJson, passwordKey, backupPayloadJson: payloadJson });

    expect(applyRealVaultMigration({ ...base, backupPersisted: false }).refusal).toBe(
      "backup-not-persisted",
    );
    expect(applyRealVaultMigration({ ...base, backupPayloadJson: "" }).refusal).toBe("backup-missing");
    expect(
      applyRealVaultMigration({ ...base, backupPayloadJson: payloadJson + " " }).refusal,
    ).toBe("backup-mismatch");
    expect(applyRealVaultMigration({ ...base, typedConfirmation: "MIGRER autre.exemple" }).refusal).toBe(
      "confirmation-mismatch",
    );
    // Another session or device wrote since the plan: the CID moved.
    expect(applyRealVaultMigration({ ...base, current: { cid: "bafy-new" } }).refusal).toBe(
      "pointer-moved",
    );
    expect(
      applyRealVaultMigration({ ...base, current: { cid: "bafy-old", updatedAt: 200 } }).refusal,
    ).toBe("remote-newer");

    const ok = applyRealVaultMigration(base);
    expect(ok.ok).toBe(true);
    expect(ok.payloadJson).toBeDefined();
    expect(ok.backup?.format).toBe(MIGRATION_BACKUP_FORMAT);
    expect(ok.backup?.construction).toBe("secp256k1-envelope");
    expect(ok.backup?.payload).toEqual(JSON.parse(payloadJson));

    // The applied payload opens with the same password.
    const reopened = await openVaultPayloadOnMobile(
      ok.payloadJson!,
      PASSWORD,
      (JSON.parse(payloadJson) as { saltHex: string }).saltHex,
      async (password: string, salt: Uint8Array) => deriveKeyFromPasswordArgon2(password, salt),
    );
    expect(reopened.vault.entries.length).toBe(1);
    // Default flag untouched after an apply.
    expect(isPqHybridWriteEnabled()).toBe(false);
  }, 60000);

  it("refuses apply in a release build", async () => {
    const { payloadJson, vaultJson, passwordKey } = await fixture();
    (globalThis as Record<string, unknown>)[DEV_KEY] = false;
    const outcome = applyRealVaultMigration(
      applyInput({ payloadJson, vaultJson, passwordKey, backupPayloadJson: payloadJson }),
    );
    expect(outcome.refusal).toBe("dev-build-required");
  });

  it("refuses the tool itself outside a dev build", async () => {
    (globalThis as Record<string, unknown>)[DEV_KEY] = false;
    await expect(withDevHybridWriteFlag(() => 1)).rejects.toThrow(/dev-only/);
  });

  it("rolls back from the saved file, after the in-memory window", async () => {
    const { payloadJson, vaultJson, passwordKey } = await fixture();
    const applied = applyRealVaultMigration(
      applyInput({ payloadJson, vaultJson, passwordKey, backupPayloadJson: payloadJson }),
    );
    expect(applied.ok).toBe(true);

    const backupJson = JSON.stringify(applied.backup);
    const restored = rollbackRealVaultMigration(backupJson);
    expect(restored.ok).toBe(true);
    expect(JSON.parse(restored.payloadJson!)).toEqual(JSON.parse(payloadJson));
    expect(restored.facts?.construction).toBe("secp256k1-envelope");

    // Unreadable backups are refused, not guessed.
    expect(rollbackRealVaultMigration("{}").ok).toBe(false);
    expect(rollbackRealVaultMigration("not json").ok).toBe(false);
  });

  it("bounds the in-memory rollback window", () => {
    const rollback = {
      previous: { ciphertext: "aa", nonce: "bb", version: 4 } as never,
      expiresAt: new Date(1000 + MIGRATION_ROLLBACK_WINDOW_MS).toISOString(),
    };
    expect(() => rollbackWithinWindow(rollback, new Date(2000))).not.toThrow();
    expect(() => rollbackWithinWindow(rollback, new Date(1000 + MIGRATION_ROLLBACK_WINDOW_MS + 1))).toThrow(
      /expired/,
    );
  });

  it("journals without secrets", async () => {
    const { payloadJson, vaultJson, passwordKey } = await fixture();
    const applied = applyRealVaultMigration(
      applyInput({ payloadJson, vaultJson, passwordKey, backupPayloadJson: payloadJson }),
    );
    const line = applied.log.join("\n");
    expect(line).toContain("step=apply");
    for (const secret of [PASSWORD, "s3cret-value", payloadJson, (JSON.parse(payloadJson) as { ciphertext: string }).ciphertext]) {
      expect(line).not.toContain(secret);
    }
    // Extra fields cannot reach a log line.
    const noisy = migrationLog({
      step: "plan",
      outcome: "ok",
      detail: "x".repeat(400),
      password: PASSWORD,
    } as never);
    expect(noisy).not.toContain(PASSWORD);
    expect(noisy.length).toBeLessThan(200);
  });
});
