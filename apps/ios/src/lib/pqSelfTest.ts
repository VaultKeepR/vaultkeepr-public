/**
 * Dev-only post-quantum self-test.
 *
 * Runs the whole hybrid story on a throwaway vault, inside the app, on the
 * device: the write flag, a fresh hybrid vault, locking and reopening it, a
 * vault that predates the migration, the migration plan / dry run / apply /
 * rollback, a password change, and opening payloads produced by the CLI and
 * the core library.
 *
 * Rules this module keeps:
 * - reachable only from `__DEV__` code, and it refuses to run otherwise;
 * - never touches the real vault, only in-memory fixtures and a disposable
 *   password / salt pair;
 * - logs one `[pq-test]` line per step with a status and a non-secret detail:
 *   versions, constructions, entry counts, sizes. No key material, no
 *   password, no ciphertext;
 * - logs `START` / `END <id> <ms>` per step and yields to the UI between them,
 *   so a long key derivation shows up as a slow step rather than a freeze;
 * - the anti-capture protection of the app is untouched.
 */
import { logger } from "@vaultkeepr/logger";
import {
  MIGRATION_ROLLBACK_WINDOW_MS,
  applyVaultEnvelopeMigration,
  createEmptyVault,
  addEntry,
  createVaultPayloadForMobile,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  generateSaltArgon2,
  isPqHybridWriteEnabled,
  openVaultPayloadOnMobile,
  parseVault,
  planVaultEnvelopeMigration,
  resolveEnvelopeAlgorithm,
  rewrapVaultPayloadForMobile,
  rollbackVaultEnvelopeMigration,
  setPqHybridWriteEnabled,
  type DerivePasswordKeyFn,
  type EnvelopeAlgorithm,
  type MobileWrittenPayload,
  type Vault
} from "@vaultkeepr/core";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

import hybridFixture from "./__fixtures__/pqHybridPayload.cli.json";
import secpFixture from "./__fixtures__/pqSecp256k1Payload.cli.json";

declare const __DEV__: boolean | undefined;

export type PqSelfTestStatus = "PASS" | "FAIL" | "SKIP";

export interface PqSelfTestStep {
  id: string;
  label: string;
  status: PqSelfTestStatus;
  /** Version, construction, counts, sizes. Never key material. */
  detail: string;
}

export interface PqSelfTestReport {
  steps: PqSelfTestStep[];
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  /** Key derivations actually computed, and their cost. Never key material. */
  kdf: { computed: number; reused: number; totalMs: number; slowestMs: number };
  /** Id of the step that took the longest, with its duration. */
  slowest: { id: string; ms: number } | null;
}

/** One step of progress, so a screen can show where the run is. */
export interface PqSelfTestProgress {
  phase: "start" | "end";
  /** 1-based index of the step. */
  index: number;
  total: number;
  id: string;
  label: string;
  /** Set on `end` only. */
  ms?: number;
}

export interface PqSelfTestOptions {
  /**
   * Key derivation used by the steps. Defaults to the real Argon2id of the
   * app; tests inject a fast stub so the scenario stays a unit test.
   *
   * On device, pass the app's own derivation (the WebView / hash-wasm one, on
   * the native Argon2 of the platform when available): the pure JavaScript
   * fallback costs about 100 s per derivation in a Hermes debug build, which
   * blocks the JS thread for minutes over the whole scenario.
   */
  deriveKey?: DerivePasswordKeyFn;
  /** Receives each finished step as soon as it is known. */
  onStep?: (step: PqSelfTestStep) => void;
  /** Receives the start and the end of every step. */
  onProgress?: (progress: PqSelfTestProgress) => void;
}

/** Number of steps of the scenario; the UI shows "step i / 13". */
export const PQ_SELF_TEST_STEP_COUNT = 13;

/** Disposable credentials of this scenario. Never used by the real vault. */
const TEST_PASSWORD = "pq-selftest-disposable-vault";
const TEST_PASSWORD_NEXT = "pq-selftest-disposable-vault-rotated";

/** A single derivation above this is worth shouting about in the console. */
const SLOW_KDF_MS = 5_000;

type StoredForm = MobileWrittenPayload & { saltHex: string };

function buildVaultJson(): string {
  let vault = createEmptyVault();
  vault = addEntry(vault, {
    title: "PQ self-test",
    url: "https://self-test.vaultkeepr.xyz",
    username: "self-test-user",
    password: "self-test-password"
  });
  return JSON.stringify(vault);
}

function algorithmOf(payload: MobileWrittenPayload): EnvelopeAlgorithm | null {
  return payload.envelope ? resolveEnvelopeAlgorithm(payload.envelope) : null;
}

function describe(payload: MobileWrittenPayload): string {
  const alg = algorithmOf(payload);
  return `v${payload.version} ${alg ?? "no-envelope"}`;
}

function fail(message: string): never {
  throw new Error(message);
}

/**
 * Opens a stored payload of any construction with the password, the way the
 * app does at unlock.
 */
async function openStored(
stored: StoredForm,
password: string,
deriveKey: DerivePasswordKeyFn)
: Promise<{ vault: Vault; algorithm: EnvelopeAlgorithm | null; version: number }> {
  if (stored.envelope) {
    return openVaultPayloadOnMobile(
      JSON.stringify(stored),
      password,
      stored.saltHex,
      deriveKey
    );
  }
  const passwordKey = await deriveKey(password, hexToBytes(stored.saltHex));
  const plaintext = decryptVault(
    {
      ciphertext: stored.ciphertext,
      nonce: stored.nonce,
      commitment: stored.commitment,
      version: stored.version
    },
    passwordKey,
    { wipeKeyAfterUse: false }
  );
  const vault = parseVault(plaintext as string);
  return { vault, algorithm: null, version: stored.version };
}

function expectThrow(fn: () => unknown, matcher: RegExp, what: string): string {
  try {
    fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!matcher.test(message)) {
      fail(`${what}: refused with an unexpected message (${message})`);
    }
    return message;
  }
  fail(`${what}: accepted, but it had to be refused`);
}

/**
 * Runs the scenario. Refuses to run outside a development build, so a release
 * bundle cannot be talked into exercising a write path it cannot own.
 */
export async function runPqSelfTest(
options: PqSelfTestOptions = {})
: Promise<PqSelfTestReport> {
  if (!(typeof __DEV__ === "boolean" && __DEV__)) {
    throw new Error("The post-quantum self-test only runs in a development build");
  }

  const baseDerive: DerivePasswordKeyFn =
  options.deriveKey ??
  (async (password, saltBytes) => deriveKeyFromPasswordArgon2(password, saltBytes));

  // The scenario derives the same password over the same salt several times
  // (reopening after locking, rereading a stored payload). Each derivation is
  // the expensive part, so keep the results of this disposable run in memory
  // for the duration of the run and hand out copies, since callers may wipe
  // the key they receive.
  const keyCache = new Map<string, Uint8Array>();
  const kdf = { computed: 0, reused: 0, totalMs: 0, slowestMs: 0 };
  const deriveKey: DerivePasswordKeyFn = async (password, saltBytes) => {
    const cacheKey = `${bytesToHex(saltBytes)}|${password}`;
    const cached = keyCache.get(cacheKey);
    if (cached) {
      kdf.reused += 1;
      return new Uint8Array(cached);
    }
    const startedAt = Date.now();
    const derived = await baseDerive(password, saltBytes);
    const ms = Date.now() - startedAt;
    kdf.computed += 1;
    kdf.totalMs += ms;
    if (ms > kdf.slowestMs) kdf.slowestMs = ms;
    if (ms > SLOW_KDF_MS) {
      const line = `[pq-test] KDF SLOW ${ms} ms for one derivation (${kdf.computed} computed so far)`;
      logger.info(line);
      console.log(line);
    }
    keyCache.set(cacheKey, new Uint8Array(derived));
    return derived;
  };

  const startedAt = Date.now();
  const steps: PqSelfTestStep[] = [];
  const timings: { id: string; ms: number }[] = [];
  let index = 0;
  const say = (line: string) => {
    logger.info(line);
    console.log(line);
  };
  /** Lets the UI paint between two steps instead of freezing for the run. */
  const letTheScreenBreathe = (): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
  const emit = (step: PqSelfTestStep) => {
    steps.push(step);
    const detail = step.detail ? ` ${step.detail}` : "";
    say(`[pq-test] ${step.status} ${step.id}${detail}`);
    options.onStep?.(step);
  };

  const run = async (
  id: string,
  label: string,
  body: () => Promise<string>)
  : Promise<void> => {
    index += 1;
    const stepStartedAt = Date.now();
    say(`[pq-test] START ${index}/${PQ_SELF_TEST_STEP_COUNT} ${id}`);
    options.onProgress?.({
      phase: "start",
      index,
      total: PQ_SELF_TEST_STEP_COUNT,
      id,
      label
    });
    // Argon2id and the KEM are synchronous JavaScript: without this, the
    // screen keeps showing the previous step for the whole wall-clock time.
    await letTheScreenBreathe();
    let step: PqSelfTestStep;
    try {
      const detail = await body();
      step = { id, label, status: "PASS", detail };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      step = { id, label, status: "FAIL", detail: message };
    }
    const ms = Date.now() - stepStartedAt;
    timings.push({ id, ms });
    say(`[pq-test] END ${index}/${PQ_SELF_TEST_STEP_COUNT} ${id} ${ms} ms`);
    options.onProgress?.({ phase: "end", index, total: PQ_SELF_TEST_STEP_COUNT, id, label, ms });
    emit(step);
  };

  const vaultJson = buildVaultJson();
  const salt = generateSaltArgon2();
  const saltHex = bytesToHex(salt);
  const previousOverride = isPqHybridWriteEnabled();

  // Nothing below may leave the device in a hybrid-writing state.
  setPqHybridWriteEnabled(false);

  try {
    await run("flag-refuses-hybrid", "write flag off refuses a hybrid write", async () => {
      const message = expectThrow(
        () => createVaultPayloadForMobile(vaultJson, new Uint8Array(32), {
          mode: "hybrid-envelope"
        }),
        /hybrid writes are disabled/i,
        "hybrid write with the flag off"
      );
      return `refused: ${message.slice(0, 48)}…`;
    });

    setPqHybridWriteEnabled(true);
    const passwordKey = await deriveKey(TEST_PASSWORD, salt);

    let hybridStored: StoredForm | null = null;
    await run("fresh-hybrid-write", "a fresh vault is written as a hybrid envelope", async () => {
      const written = createVaultPayloadForMobile(vaultJson, passwordKey, { mode: "auto" });
      if (written.construction !== "hybrid-envelope") {
        fail(`construction is ${written.construction}, expected hybrid-envelope`);
      }
      if (written.payload.version !== 5) {
        fail(`payload version is ${written.payload.version}, expected 5`);
      }
      hybridStored = {
        ...written.payload,
        saltHex
      } as StoredForm;
      return `${describe(written.payload)} ${JSON.stringify(hybridStored).length} B`;
    });

    await run("fresh-hybrid-reopen", "lock then reopen the hybrid vault with its password", async () => {
      if (!hybridStored) fail("no hybrid payload was written");
      const opened = await openStored(hybridStored, TEST_PASSWORD, deriveKey);
      if (opened.vault.entries.length !== 1) {
        fail(`reopened vault has ${opened.vault.entries.length} entries, expected 1`);
      }
      if (opened.algorithm !== "x25519-ml-kem-768-hkdf-sha256") {
        fail(`opened with ${opened.algorithm ?? "no envelope"}, expected the hybrid label`);
      }
      return `${opened.vault.entries.length} entry, v${opened.version}`;
    });

    await run("existing-password-key-stays", "an existing password-key vault is not upgraded", async () => {
      const legacy = createVaultPayloadForMobile(vaultJson, passwordKey, {
        mode: "password-key"
      });
      const stored: StoredForm = { ...legacy.payload, saltHex } as StoredForm;
      const resaved = rewrapVaultPayloadForMobile(vaultJson, legacy.payload, passwordKey);
      if (resaved.construction !== "password-key") {
        fail(`saving kept ${resaved.construction}, expected password-key`);
      }
      if (resaved.payload.version === 5) {
        fail("saving silently produced a v5 payload");
      }
      const opened = await openStored(stored, TEST_PASSWORD, deriveKey);
      return `${describe(resaved.payload)}, ${opened.vault.entries.length} entry reopened`;
    });

    const secpStored = secpFixture.payload as unknown as StoredForm;
    await run("existing-secp256k1-stays", "an existing secp256k1 envelope is not upgraded", async () => {
      const resaved = rewrapVaultPayloadForMobile(
        vaultJson,
        secpFixture.payload as unknown as MobileWrittenPayload,
        passwordKey
      );
      if (resaved.construction !== "secp256k1-envelope") {
        fail(`saving kept ${resaved.construction}, expected secp256k1-envelope`);
      }
      const opened = await openStored(
        { ...secpStored, saltHex: secpFixture.saltHex },
        secpFixture.password,
        deriveKey
      );
      if (opened.vault.entries.length !== 1) {
        fail(`fixture opened with ${opened.vault.entries.length} entries`);
      }
      return `${describe(resaved.payload)}, ${opened.vault.entries.length} entry reopened`;
    });

    await run("migration-plan", "the migration plan only targets non-hybrid vaults", async () => {
      const onSecp = planVaultEnvelopeMigration(
        secpFixture.payload as unknown as MobileWrittenPayload
      );
      if (!onSecp.applicable || onSecp.to !== "hybrid-envelope") {
        fail(`plan on secp256k1 is ${JSON.stringify(onSecp)}`);
      }
      if (!hybridStored) fail("no hybrid payload was written");
      const onHybrid = planVaultEnvelopeMigration(hybridStored);
      if (onHybrid.applicable || onHybrid.reason !== "already-hybrid") {
        fail(`plan on a hybrid payload is ${JSON.stringify(onHybrid)}`);
      }
      return `${onSecp.from} → ${onSecp.to}, already-hybrid detected`;
    });

    await run("migration-dry-run", "a dry run computes without changing the stored payload", async () => {
      const before = JSON.stringify(secpFixture.payload);
      const plan = applyVaultEnvelopeMigration(
        vaultJson,
        secpFixture.payload as unknown as MobileWrittenPayload,
        passwordKey,
        { dryRun: true }
      );
      if (!plan.changed || !plan.dryRun || !plan.payload) {
        fail(`dry run returned ${JSON.stringify({ changed: plan.changed, dryRun: plan.dryRun })}`);
      }
      if (JSON.stringify(secpFixture.payload) !== before) {
        fail("the dry run mutated the input payload");
      }
      const opened = await openStored(
        { ...(plan.payload as StoredForm), saltHex },
        TEST_PASSWORD,
        deriveKey
      );
      return `${describe(plan.payload)}, opens with ${opened.vault.entries.length} entry`;
    });

    let migrated: StoredForm | null = null;
    let rollback: { previous: MobileWrittenPayload; expiresAt: string } | null = null;
    await run("migration-apply", "the migration writes a hybrid payload that reopens", async () => {
      const result = applyVaultEnvelopeMigration(
        vaultJson,
        secpFixture.payload as unknown as MobileWrittenPayload,
        passwordKey
      );
      if (!result.changed || result.to !== "hybrid-envelope" || !result.payload) {
        fail(`migration returned ${JSON.stringify({ changed: result.changed, to: result.to })}`);
      }
      if (!result.rollback) fail("the migration returned no rollback state");
      migrated = { ...(result.payload as StoredForm), saltHex };
      rollback = result.rollback;
      const opened = await openStored(migrated, TEST_PASSWORD, deriveKey);
      if (opened.algorithm !== "x25519-ml-kem-768-hkdf-sha256") {
        fail(`migrated payload opened with ${opened.algorithm ?? "no envelope"}`);
      }
      return `${result.from} → ${result.to}, reopened`;
    });

    await run("migration-rollback", "the rollback restores the previous payload, and expires", async () => {
      if (!rollback) fail("no rollback state was produced");
      const restored = rollbackVaultEnvelopeMigration(rollback);
      const opened = await openStored(
        { ...(restored as StoredForm), saltHex: secpFixture.saltHex },
        secpFixture.password,
        deriveKey
      );
      if (opened.version === 5) fail("the rollback restored a hybrid payload");
      const expired = new Date(
        Date.parse(rollback.expiresAt) + MIGRATION_ROLLBACK_WINDOW_MS
      );
      expectThrow(
        () => rollbackVaultEnvelopeMigration(rollback!, expired),
        /window expired/i,
        "an out-of-window rollback"
      );
      return `restored v${opened.version}, out-of-window refused`;
    });

    await run("password-change", "a password change re-wraps the hybrid envelope and rotates it", async () => {
      if (!migrated) fail("no migrated payload");
      const nextKey = await deriveKey(TEST_PASSWORD_NEXT, salt);
      const rotated = rewrapVaultPayloadForMobile(
        vaultJson,
        migrated,
        nextKey,
        { mode: "hybrid-envelope" }
      );
      const rotatedStored = { ...(rotated.payload as StoredForm), saltHex };
      const opened = await openStored(rotatedStored, TEST_PASSWORD_NEXT, deriveKey);
      if (opened.algorithm !== "x25519-ml-kem-768-hkdf-sha256") {
        fail(`rotated payload opened with ${opened.algorithm ?? "no envelope"}`);
      }
      let refused = false;
      try {
        await openStored(rotatedStored, TEST_PASSWORD, deriveKey);
      } catch {
        refused = true;
      }
      if (!refused) fail("the previous password still opens the rotated vault");
      return `v${rotated.payload.version} rotated, old password refused`;
    });

    await run("core-fixture-hybrid", "a hybrid payload written by the CLI / core opens", async () => {
      const opened = await openStored(
        { ...(hybridFixture.payload as unknown as StoredForm), saltHex: hybridFixture.saltHex },
        hybridFixture.password,
        deriveKey
      );
      if (opened.vault.entries.length !== 1) {
        fail(`fixture opened with ${opened.vault.entries.length} entries`);
      }
      return `${opened.algorithm ?? "no envelope"}, ${opened.vault.entries.length} entry`;
    });

    await run("core-fixture-secp256k1", "a secp256k1 payload written by the CLI / core opens", async () => {
      const opened = await openStored(
        { ...(secpFixture.payload as unknown as StoredForm), saltHex: secpFixture.saltHex },
        secpFixture.password,
        deriveKey
      );
      if (opened.vault.entries.length !== 1) {
        fail(`fixture opened with ${opened.vault.entries.length} entries`);
      }
      return `${opened.algorithm ?? "no envelope"}, ${opened.vault.entries.length} entry`;
    });

    await run("unknown-algorithm-refused", "an unknown envelope label is refused before any key agreement", async () => {
      if (!hybridStored) fail("no hybrid payload was written");
      const tampered = {
        ...hybridStored,
        envelope: { ...(hybridStored.envelope as object), alg: "ml-dsa-44" }
      };
      const message = await openStored(tampered as StoredForm, TEST_PASSWORD, deriveKey).then(
        () => fail("a payload with an unknown label was opened"),
        (err: unknown) => (err instanceof Error ? err.message : String(err))
      );
      return `refused: ${message.slice(0, 48)}…`;
    });
  } finally {
    // Whatever happened, put the write flag back where the operator left it.
    setPqHybridWriteEnabled(previousOverride);
  }

  const passed = steps.filter((s) => s.status === "PASS").length;
  const failed = steps.filter((s) => s.status === "FAIL").length;
  const skipped = steps.filter((s) => s.status === "SKIP").length;
  const slowest = timings.reduce<{ id: string; ms: number } | null>(
    (worst, entry) => (worst === null || entry.ms > worst.ms ? entry : worst),
    null
  );
  const report: PqSelfTestReport = {
    steps,
    passed,
    failed,
    skipped,
    durationMs: Date.now() - startedAt,
    kdf,
    slowest
  };
  say(
    `[pq-test] KDF ${kdf.computed} computed, ${kdf.reused} reused, ` +
    `${kdf.totalMs} ms total, slowest ${kdf.slowestMs} ms`
  );
  say(
    `[pq-test] SUMMARY ${failed === 0 ? "PASS" : "FAIL"} ${passed}/${steps.length} ` +
    `in ${report.durationMs} ms` +
    (slowest ? `, slowest step ${slowest.id} ${slowest.ms} ms` : "")
  );
  return report;
}
