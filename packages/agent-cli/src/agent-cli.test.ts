import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import { access, chmod, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildAgentMandateRequest,
  derivePairSecret,
  encryptForPair,
  generatePairKeypair,
  issueAgentMandate,
  type AgentMandateAllowedCommand,
  type AgentMandateFile,
  type AgentVaultSummary,
  type AgentMandateRequest,
  type VaultEntry
} from "@vaultkeepr/core";
import {
  runCommand,
  runInit,
  runList,
  runPin,
  type CommandIO,
  type SpawnLike
} from "./commands";
import { configPaths } from "./config";
import { hashBinaryFile, parseBinPinStore, verifyBinaryPin } from "./bin-pins";
import {
  ENTRY_SCOPE_EXIT_CODE,
  envKeyForEntry,
  resolveBinPath,
  urlAllowKeyForEntry
} from "./allowlist";
import { saveMandate } from "./mandate-store";
import { main, USAGE } from "./cli";
import type { FetchLike } from "./transport";

const NOW = 1_700_000_000_000;
const NODE = process.execPath;

const ENTRY_GITHUB: VaultEntry = {
  id: "entry-github",
  url: "https://github.com",
  username: "agent@vaultkeepr.test",
  password: "github-secret-value",
  title: "GitHub"
};
const ENTRY_BANK: VaultEntry = {
  id: "entry-bank",
  url: "https://bank.example",
  username: "agent@vaultkeepr.test",
  password: "bank-secret-value",
  title: "Banque",
  totpSecret: "JBSWY3DPEHPK3PXP"
};

/** Every value that must NEVER appear in a CLI output or a journal line. */
const SECRETS = [
  ENTRY_GITHUB.password,
  ENTRY_BANK.password,
  ENTRY_BANK.totpSecret as string
];

// The child process reads its own environment and writes it to a file: the
// test never sees a value on stdout, exactly like the real threat model.
const FIXTURE_SOURCE = `import { writeFileSync } from "node:fs";
const [outPath, keysJson, exitCodeRaw] = process.argv.slice(2);
const keys = JSON.parse(keysJson ?? "[]");
const env = {};
for (const key of keys) env[key] = process.env[key] ?? null;
const vkKeys = Object.keys(process.env)
  .filter((key) => key.startsWith("VK_AGENT_"))
  .sort();
writeFileSync(outPath, JSON.stringify({ env, vkKeys }), "utf8");
process.exit(Number(exitCodeRaw ?? "0"));
`;

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

function captureIo(): { io: CommandIO; stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    io: {
      out: (text) => stdout.push(text),
      err: (text) => stderr.push(text)
    }
  };
}

interface FakePairOptions {
  entries: VaultEntry[];
  allowedCommands?: AgentMandateAllowedCommand[];
  ttlMs?: number;
  /** Wrap the mandate in the pair encryption used by the other clients. */
  pairEncrypted?: boolean;
  sessionId?: string;
}

interface FakePairFetch extends FetchLike {
  calls: string[];
  lastPublicKeyHex: string | null;
  requestBodies: Array<Record<string, unknown>>;
}

function makeFakePairFetch(options: FakePairOptions): FakePairFetch {
  const calls: string[] = [];
  const requestBodies: Array<Record<string, unknown>> = [];
  const state: { publicKeyHex: string | null } = { publicKeyHex: null };
  const sessionId = options.sessionId ?? "session-abc123456";
  const phoneKeypair = generatePairKeypair();

  const fetchImpl = async (
    input: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => {
    calls.push(`${init?.method ?? "GET"} ${input}`);

    if (input.endsWith("/api/pair") && init?.method === "POST") {
      const body = JSON.parse(init.body ?? "{}") as {
        publicKeyHex?: string;
        mode?: string;
      };
      requestBodies.push(body as Record<string, unknown>);
      state.publicKeyHex = body.publicKeyHex ?? null;
      expect(body.mode).toBe("receive");
      return jsonResponse({ sessionId, expiresAt: NOW + 5 * 60 * 1000 });
    }

    if (input.endsWith(`/api/pair/${sessionId}/status`)) {
      if (!state.publicKeyHex) return jsonResponse({ error: "no session" }, 404);
      const mandate: AgentMandateFile = issueAgentMandate(state.publicKeyHex, {
        agent: "hermes",
        entries: options.entries,
        allowedCommands: options.allowedCommands,
        ttlMs: options.ttlMs,
        now: NOW
      });
      const json = JSON.stringify(mandate);
      const encryptedPayload = options.pairEncrypted
        ? encryptForPair(
            json,
            derivePairSecret(phoneKeypair.privateKey, state.publicKeyHex)
          )
        : json;
      return jsonResponse({
        completed: true,
        sourcePublicKeyHex: phoneKeypair.publicKeyHex,
        encryptedPayload
      });
    }

    return jsonResponse({ error: "unexpected" }, 404);
  };

  const fake = fetchImpl as FakePairFetch;
  Object.defineProperty(fake, "calls", { value: calls });
  Object.defineProperty(fake, "requestBodies", { value: requestBodies });
  Object.defineProperty(fake, "lastPublicKeyHex", {
    get: () => state.publicKeyHex
  });
  return fake;
}

let configDir: string;
let fixtureDir: string;
let fixturePath: string;
/** Human client's config dir: holds the derived `vault-summary.json`. */
let vaultDir: string;
/** Pin store content for NODE, hashed once for the whole file (118 MB on box). */
let nodePinStore: string;

beforeAll(async () => {
  const pathEnv = process.env.PATH ?? "";
  const resolvedNode = resolveBinPath(NODE, pathEnv);
  expect(resolvedNode).not.toBeNull();
  const digest = hashBinaryFile(resolvedNode as string);
  nodePinStore = JSON.stringify({
    version: 1,
    pins: { [resolvedNode as string]: { sha256: digest } }
  });
}, 30_000);

beforeEach(async () => {
  configDir = await mkdtemp(join(tmpdir(), "vk-agent-cli-"));
  fixtureDir = await mkdtemp(join(tmpdir(), "vk-agent-cli-fixture-"));
  fixturePath = join(fixtureDir, "envinspect.mjs");
  vaultDir = await mkdtemp(join(tmpdir(), "vk-agent-cli-vault-"));
  // The agent CLI resolves the human vault summary through VK_CONFIG_DIR:
  // pointing it at the temp dir keeps every test hermetic (the box's real
  // ~/.config/vaultkeeper must never leak into a test run).
  process.env.VK_CONFIG_DIR = vaultDir;
  await writeFile(fixturePath, FIXTURE_SOURCE, "utf8");
  // Binary identity is pinned fail-closed: existing run tests use NODE, so
  // record its pin once per fresh config dir unless a test removes it.
  await writeFile(configPaths(configDir).pinsPath, nodePinStore, { mode: 0o600 });
}, 30_000);

afterEach(async () => {
  vi.restoreAllMocks();
  delete process.env.VK_CONFIG_DIR;
  await rm(configDir, { recursive: true, force: true });
  await rm(fixtureDir, { recursive: true, force: true });
  await rm(vaultDir, { recursive: true, force: true });
});

/** Writes the summary the human `vaultkeeper` client derives from its vault. */
async function writeVaultSummary(
  entries: AgentVaultSummary["entries"],
  savedAt = NOW
): Promise<void> {
  const summary: AgentVaultSummary = { version: 1, savedAt, entries };
  await writeFile(
    join(vaultDir, "vault-summary.json"),
    JSON.stringify(summary),
    "utf8"
  );
}

async function initWith(
  fetchImpl: FetchLike,
  extra: { ttlDays?: number; request?: AgentMandateRequest } = {}
): Promise<{ code: number; io: ReturnType<typeof captureIo> }> {
  const captured = captureIo();
  const code = await runInit({
    configDir,
    fetchImpl,
    io: captured.io,
    now: () => NOW,
    sleep: async () => {},
    renderQr: async () => "QR",
    ...extra
  });
  return { code, io: captured };
}

/** Stores a mandate directly (no pair round-trip, no network). */
async function storeMandate(
  entries: VaultEntry[],
  allowedCommands?: AgentMandateAllowedCommand[],
  ttlMs = 30 * 24 * 60 * 60 * 1000,
  issuedAt = NOW
): Promise<void> {
  const keypair = generatePairKeypair();
  const mandate = issueAgentMandate(keypair.publicKeyHex, {
    agent: "hermes",
    entries,
    allowedCommands,
    ttlMs,
    now: issuedAt
  });
  await saveMandate(configDir, mandate, keypair.privateKey);
}

function fakeChild(code = 0): ChildProcess {
  const emitter = new EventEmitter() as unknown as ChildProcess;
  setImmediate(() => {
    (emitter as unknown as EventEmitter).emit("exit", code, null);
  });
  return emitter;
}

interface SpawnCall {
  cmd: string;
  args: readonly string[];
  env: NodeJS.ProcessEnv;
}

interface RunOutcome {
  code: number;
  stdout: string;
  stderr: string;
  spawnCalls: SpawnCall[];
}

async function runCli(
  argv: string[],
  options: { entryId?: string; useRealProcess?: boolean; env?: NodeJS.ProcessEnv; envExtra?: NodeJS.ProcessEnv } = {}
): Promise<RunOutcome> {
  const captured = captureIo();
  const spawnCalls: SpawnCall[] = [];
  const spawnImpl: SpawnLike = (cmd, args, spawnOptions) => {
    spawnCalls.push({
      cmd,
      args,
      env: (spawnOptions.env ?? {}) as NodeJS.ProcessEnv
    });
    return fakeChild(0);
  };

  const code = await runCommand({
    argv,
    entryId: options.entryId,
    configDir,
    io: captured.io,
    now: () => NOW,
    env: options.env ?? {
      PATH: process.env.PATH ?? "",
      HOME: process.env.HOME ?? "",
      ...(options.envExtra ?? {})
    },
    ...(options.useRealProcess ? {} : { spawnImpl })
  });

  return {
    code,
    stdout: captured.stdout.join(""),
    stderr: captured.stderr.join(""),
    spawnCalls
  };
}

function expectNoSecret(text: string): void {
  for (const secret of SECRETS) {
    expect(text).not.toContain(secret);
  }
}

describe("vaultkeepr-agent init", () => {
  it("roundtrip: init stores a mandate that run can then execute against", async () => {
    const fakeFetch = makeFakePairFetch({
      entries: [ENTRY_GITHUB],
      allowedCommands: [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    });
    const { code, io } = await initWith(fakeFetch);

    expect(code).toBe(0);
    const stdout = io.stdout.join("");
    expect(stdout).toContain("vk-pair://session-abc123456/");
    expect(stdout).toContain(fakeFetch.lastPublicKeyHex ?? "missing-key");
    expect(io.stderr.join("")).toBe("");
    expectNoSecret(stdout);

    const outPath = join(fixtureDir, "env.json");
    const envKey = envKeyForEntry(ENTRY_GITHUB.id);
    const run = await runCli(
      [NODE, fixturePath, outPath, JSON.stringify([envKey]), "0"],
      { useRealProcess: true }
    );

    expect(run.code).toBe(0);
    expectNoSecret(run.stdout + run.stderr);

    const observed = JSON.parse(await readFile(outPath, "utf8")) as {
      env: Record<string, string | null>;
      vkKeys: string[];
    };
    expect(observed.env[envKey]).toBe(ENTRY_GITHUB.password);
  });

  it("accepts a pair-encrypted mandate payload", async () => {
    const fakeFetch = makeFakePairFetch({
      entries: [ENTRY_BANK],
      pairEncrypted: true
    });
    const { code } = await initWith(fakeFetch);
    expect(code).toBe(0);

    const captured = captureIo();
    const listCode = await runList({
      configDir,
      io: captured.io,
      now: () => NOW
    });
    expect(listCode).toBe(0);
    expect(captured.stdout.join("")).toContain(ENTRY_BANK.id);
    expectNoSecret(captured.stdout.join(""));
  });

  it("writes the config directory in 700 and its files in 600", async () => {
    const fakeFetch = makeFakePairFetch({
      entries: [ENTRY_GITHUB],
      allowedCommands: [{ entryId: ENTRY_GITHUB.id, bin: NODE }]
    });
    const { code } = await initWith(fakeFetch);
    expect(code).toBe(0);

    const paths = configPaths(configDir);
    const dirMode = (await stat(paths.dir)).mode & 0o777;
    const mandateMode = (await stat(paths.mandatePath)).mode & 0o777;
    const keyMode = (await stat(paths.keyPath)).mode & 0o777;

    expect(dirMode).toBe(0o700);
    expect(mandateMode).toBe(0o600);
    expect(keyMode).toBe(0o600);

    const keyFile = JSON.parse(await readFile(paths.keyPath, "utf8")) as {
      privateKeyHex: string;
    };
    expect(keyFile.privateKeyHex).toMatch(/^[0-9a-f]{64}$/);

    // The journal is created by the first run and must stay owner-only.
    const run = await runCli([NODE, fixturePath, join(fixtureDir, "env.json"), "[]"]);
    expect(run.code).toBe(0);
    expect((await stat(paths.logPath)).mode & 0o777).toBe(0o600);
  });

  it("reports an expired pair session instead of hanging", async () => {
    const captured = captureIo();
    let clock = NOW;
    const expiredFetch: FetchLike = async (input) => {
      if (input.endsWith("/api/pair")) {
        return jsonResponse({
          sessionId: "session-expired",
          expiresAt: NOW + 1000
        });
      }
      clock += 2000;
      return jsonResponse({ completed: false });
    };

    const code = await runInit({
      configDir,
      fetchImpl: expiredFetch,
      io: captured.io,
      now: () => clock,
      sleep: async () => {},
      renderQr: async () => "",
      pollIntervalMs: 1000
    });

    expect(code).toBe(1);
    expect(captured.stderr.join("")).toContain("pairing session expired");
  });

  it("carries the mandate request in the pair session (option A) and never seals anything locally", async () => {
    const request = buildAgentMandateRequest({
      now: NOW,
      ttlDays: 7,
      entries: [
        {
          entryId: ENTRY_GITHUB.id,
          bin: "vaultkeeper-agent-http",
          urlPrefixes: ["https://api.github.com"]
        }
      ]
    });
    const fakeFetch = makeFakePairFetch({ entries: [ENTRY_GITHUB] });
    const { code, io } = await initWith(fakeFetch, { request });
    expect(code).toBe(0);
    // The very body the relay stores for the phone to read.
    expect(fakeFetch.requestBodies).toHaveLength(1);
    expect(fakeFetch.requestBodies[0].request).toEqual(request);
    expect(fakeFetch.requestBodies[0].mode).toBe("receive");
    expect(io.stdout.join("")).toContain("VaultKeepR mandate request");
    expect(io.stdout.join("")).toContain("1 entry(ies) · 7 day(s)");
    expect(io.stdout.join("")).toContain("only signer");
  });

  it("keeps the session body unchanged when no request is attached (old flow)", async () => {
    const fakeFetch = makeFakePairFetch({ entries: [ENTRY_GITHUB] });
    const { code, io } = await initWith(fakeFetch);
    expect(code).toBe(0);
    expect(fakeFetch.requestBodies[0]).not.toHaveProperty("request");
    expect(io.stdout.join("")).toContain("VaultKeepR agent mandate");
    expect(io.stdout.join("")).not.toContain("VaultKeepR mandate request");
  });

  it("refuses a missing, unreadable or malformed --request-file", async () => {
    const stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(await main(["mandate"])).toBe(2);

      const missing = join(fixtureDir, "absent.json");
      expect(await main(["mandate", "--request-file", missing])).toBe(2);

      const malformed = join(fixtureDir, "malformed.json");
      await writeFile(malformed, "{ not json", "utf8");
      expect(await main(["mandate", "--request-file", malformed])).toBe(2);

      const wrongShape = join(fixtureDir, "wrong.json");
      await writeFile(wrongShape, JSON.stringify({ version: 1, kind: "nope" }), "utf8");
      expect(await main(["mandate", "--request-file", wrongShape])).toBe(2);

      const messages = stderrSpy.mock.calls.map((call) => String(call[0])).join("");
      expect(messages).toContain("--request-file");
      expect(messages).toContain("illisible");
      expect(messages).toContain("invalide");
    } finally {
      stderrSpy.mockRestore();
    }
  });
});

describe("vaultkeepr-agent run — environment injection", () => {
  it("hands the allowlisted value to the child through its environment only", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );

    const outPath = join(fixtureDir, "env.json");
    const envKey = envKeyForEntry(ENTRY_GITHUB.id);
    const run = await runCli(
      [NODE, fixturePath, outPath, JSON.stringify([envKey]), "0"],
      { useRealProcess: true }
    );

    expect(run.code).toBe(0);
    // The CLI itself prints nothing at all.
    expect(run.stdout).toBe("");
    expect(run.stderr).toBe("");
    expectNoSecret(run.stdout + run.stderr);

    const observed = JSON.parse(await readFile(outPath, "utf8")) as {
      env: Record<string, string | null>;
      vkKeys: string[];
    };
    expect(observed.env[envKey]).toBe(ENTRY_GITHUB.password);
    // Only allowlisted keys reach the child: nothing else is injected.
    expect(observed.vkKeys).toEqual([envKey]);
  });

  it("never forwards the human CLI identity passphrase to the child", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );
    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]", "0"],
      { envExtra: { VK_IDENTITY_PASSPHRASE: "human-identity-passphrase" } }
    );
    expect(run.code).toBe(0);
    expect(run.spawnCalls).toHaveLength(1);
    expect(run.spawnCalls[0]?.env.VK_IDENTITY_PASSPHRASE).toBeUndefined();
  });

  it("carries the rule's URL allowlist to the child under VK_AGENT_URLALLOW", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [
        {
          entryId: ENTRY_GITHUB.id,
          bin: NODE,
          argvPrefix: [fixturePath],
          allowedUrlPrefixes: ["https://api.github.com"]
        }
      ]
    );

    const outPath = join(fixtureDir, "env.json");
    const envKey = envKeyForEntry(ENTRY_GITHUB.id);
    const allowKey = urlAllowKeyForEntry(ENTRY_GITHUB.id);
    const run = await runCli(
      [NODE, fixturePath, outPath, JSON.stringify([envKey, allowKey]), "0"],
      { useRealProcess: true }
    );

    expect(run.code).toBe(0);
    expectNoSecret(run.stdout + run.stderr);
    const observed = JSON.parse(await readFile(outPath, "utf8")) as {
      env: Record<string, string | null>;
      vkKeys: string[];
    };
    expect(observed.env[allowKey]).toBe(
      JSON.stringify(["https://api.github.com"])
    );
    // Both keys share the stripped `VK_AGENT_` prefix.
    expect(observed.vkKeys).toEqual([envKey, allowKey].sort());
  });

  it("never puts a value on the child command line or in the journal", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );

    const outPath = join(fixtureDir, "env.json");
    const envKey = envKeyForEntry(ENTRY_GITHUB.id);
    const run = await runCli([NODE, fixturePath, outPath, JSON.stringify([envKey]), "0"]);

    expect(run.code).toBe(0);
    expect(run.spawnCalls).toHaveLength(1);
    const call = run.spawnCalls[0]!;
    // The value travels in the environment, never on the command line.
    expectNoSecret(call.args.join(" "));
    expect(call.env[envKey]).toBe(ENTRY_GITHUB.password);

    const logRaw = await readFile(configPaths(configDir).logPath, "utf8");
    expectNoSecret(logRaw);
    const line = JSON.parse(logRaw.trim()) as {
      ts: number;
      cmd: string[];
      envKeys: string[];
    };
    expect(line.ts).toBe(NOW);
    expect(line.cmd).toEqual([NODE, fixturePath, outPath, JSON.stringify([envKey]), "0"]);
    expect(line.cmd.join(" ")).not.toContain(ENTRY_GITHUB.password);
    expect(line.envKeys).toEqual([envKey]);
    expect(Object.keys(line).sort()).toEqual(["cmd", "envKeys", "ts"]);
  });

  it("propagates the child exit code", async () => {
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: NODE }]);

    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]", "7"],
      { useRealProcess: true }
    );

    expect(run.code).toBe(7);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("restricts the injection to --entry", async () => {
    await storeMandate(
      [ENTRY_GITHUB, ENTRY_BANK],
      [
        { entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] },
        { entryId: ENTRY_BANK.id, bin: NODE, argvPrefix: [fixturePath] }
      ]
    );

    const outPath = join(fixtureDir, "env.json");
    const githubKey = envKeyForEntry(ENTRY_GITHUB.id);
    const bankKey = envKeyForEntry(ENTRY_BANK.id);

    const both = await runCli(
      [NODE, fixturePath, outPath, JSON.stringify([githubKey, bankKey]), "0"],
      { useRealProcess: true }
    );
    expect(both.code).toBe(0);
    const seenBoth = JSON.parse(await readFile(outPath, "utf8")) as {
      env: Record<string, string | null>;
    };
    expect(seenBoth.env[githubKey]).toBe(ENTRY_GITHUB.password);
    expect(seenBoth.env[bankKey]).toBe(ENTRY_BANK.password);

    const single = await runCli(
      [NODE, fixturePath, outPath, JSON.stringify([githubKey, bankKey]), "0"],
      { entryId: ENTRY_BANK.id, useRealProcess: true }
    );
    expect(single.code).toBe(0);
    const seenSingle = JSON.parse(await readFile(outPath, "utf8")) as {
      env: Record<string, string | null>;
      vkKeys: string[];
    };
    expect(seenSingle.env[bankKey]).toBe(ENTRY_BANK.password);
    expect(seenSingle.env[githubKey]).toBeNull();
    expect(seenSingle.vkKeys).toEqual([bankKey]);
    expectNoSecret(single.stdout + single.stderr);
  });
});

describe("vaultkeepr-agent run — refusals", () => {
  it("refuses a binary the mandate does not allow and never spawns it", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );

    const run = await runCli(["/bin/sh", "-c", "true"]);

    expect(run.code).not.toBe(0);
    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("not allowed");
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses a bare binary name that is not in the mandate either", async () => {
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: NODE }]);

    const run = await runCli(["sh", "-c", "true"]);

    expect(run.code).toBe(1);
    expect(run.spawnCalls).toHaveLength(0);
    expect(run.stderr).toContain("not allowed");
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses a command whose arguments fall outside the mandated argvPrefix", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: ["api"] }]
    );

    const outPath = join(fixtureDir, "env.json");
    const envKey = envKeyForEntry(ENTRY_GITHUB.id);
    const run = await runCli([NODE, fixturePath, outPath, JSON.stringify([envKey])]);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("arguments not allowed");
    expect(run.spawnCalls).toHaveLength(0);
    await expect(access(outPath)).rejects.toThrow();
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses an entry that is not allowlisted for this binary", async () => {
    await storeMandate(
      [ENTRY_GITHUB, ENTRY_BANK],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );

    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]"],
      { entryId: ENTRY_BANK.id }
    );

    expect(run.code).toBe(1);
    expect(run.stderr).toContain(`entry ${ENTRY_BANK.id} not allowed`);
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses every command when the mandate carries no allowlist", async () => {
    await storeMandate([ENTRY_GITHUB]);

    const run = await runCli([NODE, fixturePath, join(fixtureDir, "env.json"), "[]"]);

    expect(run.code).toBe(1);
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses an unknown binary without leaking anything", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: "definitely-not-a-binary" }]
    );

    const run = await runCli(["definitely-not-a-binary", "--version"]);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("binary not found");
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("fails cleanly on an expired mandate", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE }],
      1000,
      NOW - 40 * 24 * 60 * 60 * 1000
    );

    const run = await runCli([NODE, fixturePath, join(fixtureDir, "env.json"), "[]"]);

    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("mandate expired");
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("reports a missing configuration instead of crashing", async () => {
    const captured = captureIo();
    const code = await runCommand({
      argv: [NODE, fixturePath],
      configDir: join(configDir, "absent"),
      io: captured.io,
      now: () => NOW,
      env: { PATH: process.env.PATH ?? "" },
      spawnImpl: () => {
        throw new Error("must not spawn");
      }
    });

    expect(code).toBe(1);
    expect(captured.stderr.join("")).toContain('run "vaultkeepr-agent init"');
    expectNoSecret(captured.stdout.join("") + captured.stderr.join(""));
  });
});

describe("vaultkeepr-agent run — --entry: id prefix and label refusal", () => {
  // Built inside each test: fixturePath only exists once beforeEach has run.
  const bothRules = () => [
    { entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] },
    { entryId: ENTRY_BANK.id, bin: NODE, argvPrefix: [fixturePath] }
  ];

  function captureProcessStreams() {
    const stdout: string[] = [];
    const stderr: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
      stdout.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: unknown) => {
      stderr.push(String(chunk));
      return true;
    });
    return { stdout, stderr };
  }

  it("resolves an unambiguous ID prefix exactly like the full ID", async () => {
    await storeMandate([ENTRY_GITHUB, ENTRY_BANK], bothRules());

    const githubKey = envKeyForEntry(ENTRY_GITHUB.id);
    const bankKey = envKeyForEntry(ENTRY_BANK.id);
    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]"],
      { entryId: "entry-ban" }
    );

    expect(run.code).toBe(0);
    expect(run.spawnCalls).toHaveLength(1);
    expect(run.spawnCalls[0]?.env[bankKey]).toBe(ENTRY_BANK.password);
    expect(run.spawnCalls[0]?.env[githubKey]).toBeUndefined();
    expect(run.stderr).toBe("");
    expectNoSecret(run.stdout);
  });

  it("resolves the SHORT handle printed by list, through the real CLI parser", async () => {
    // `main` reads the real clock, so the mandate is issued now.
    await storeMandate([ENTRY_GITHUB, ENTRY_BANK], bothRules(), undefined, Date.now());

    const listed = captureIo();
    expect(await runList({ configDir, io: listed.io, now: () => Date.now() })).toBe(0);
    const shortBank = listed.stdout
      .join("")
      .split("\n")
      .find((line) => line.includes(ENTRY_BANK.id))
      ?.split(/\s+/)[0];
    expect(shortBank).toBe("entry-ba");
    expect((shortBank as string).length).toBeLessThan(ENTRY_BANK.id.length);

    const outPath = join(fixtureDir, "env.json");
    const githubKey = envKeyForEntry(ENTRY_GITHUB.id);
    const bankKey = envKeyForEntry(ENTRY_BANK.id);
    const streams = captureProcessStreams();
    const previousDir = process.env.VK_AGENT_CONFIG_DIR;
    process.env.VK_AGENT_CONFIG_DIR = configDir;

    try {
      const code = await main([
        "run",
        "--entry",
        shortBank as string,
        "--",
        NODE,
        fixturePath,
        outPath,
        JSON.stringify([githubKey, bankKey])
      ]);

      expect(code, streams.stderr.join("") || streams.stdout.join("")).toBe(0);
      const observed = JSON.parse(await readFile(outPath, "utf8")) as {
        env: Record<string, string | null>;
        vkKeys: string[];
      };
      expect(observed.env[bankKey]).toBe(ENTRY_BANK.password);
      expect(observed.env[githubKey]).toBeNull();
      expect(observed.vkKeys).toEqual([bankKey]);
    } finally {
      if (previousDir === undefined) {
        delete process.env.VK_AGENT_CONFIG_DIR;
      } else {
        process.env.VK_AGENT_CONFIG_DIR = previousDir;
      }
    }
  });

  it("refuses a label with the scoped entries and where the ids come from", async () => {
    await storeMandate([ENTRY_GITHUB, ENTRY_BANK], bothRules());

    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]"],
      { entryId: "GitHub" }
    );

    expect(run.code).toBe(ENTRY_SCOPE_EXIT_CODE);
    expect(run.code).not.toBe(1);
    expect(run.spawnCalls).toHaveLength(0);
    expect(run.stderr).toContain('entry "GitHub" is not in this mandate\'s scope.');
    expect(run.stderr).toContain("The mandate covers:");
    expect(run.stderr).toContain("entry-gi (GitHub)");
    expect(run.stderr).toContain("entry-ba (Banque)");
    expect(run.stderr).toContain("vaultkeepr list --kind api");
    expect(run.stderr).toContain("labels cannot be");
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses an unknown id with the same distinct exit code (the live case)", async () => {
    await storeMandate([ENTRY_GITHUB, ENTRY_BANK], bothRules());

    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]"],
      { entryId: "openrouter" }
    );

    expect(run.code).toBe(ENTRY_SCOPE_EXIT_CODE);
    expect(run.spawnCalls).toHaveLength(0);
    expect(run.stderr).toContain('entry "openrouter" is not in this mandate\'s scope.');
    expect(run.stderr).toContain("entry-gi (GitHub)");
    expect(run.stderr).toContain("entry-ba (Banque)");
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses an ambiguous prefix and names every candidate", async () => {
    const DUP_A: VaultEntry = { ...ENTRY_GITHUB, id: "dup-prefix-aaaa", password: "dup-secret-a" };
    const DUP_B: VaultEntry = { ...ENTRY_BANK, id: "dup-prefix-bbbb", password: "dup-secret-b" };
    await storeMandate(
      [DUP_A, DUP_B],
      [
        { entryId: DUP_A.id, bin: NODE, argvPrefix: [fixturePath] },
        { entryId: DUP_B.id, bin: NODE, argvPrefix: [fixturePath] }
      ]
    );

    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]"],
      { entryId: "dup-prefix" }
    );

    expect(run.code).toBe(ENTRY_SCOPE_EXIT_CODE);
    expect(run.spawnCalls).toHaveLength(0);
    expect(run.stderr).toContain('entry prefix "dup-prefix" matches 2 scoped entries');
    expect(run.stderr).toContain("dup-prefix-a");
    expect(run.stderr).toContain("dup-prefix-b");
    expect(run.stderr).not.toContain("dup-secret-a");
    expect(run.stderr).not.toContain("dup-secret-b");
  });

  it("keeps exit code 1 when the entry is in scope but not allowed for the binary", async () => {
    // Pins the distinction: mandate refusal (1) vs wrong --entry handle (3).
    await storeMandate(
      [ENTRY_GITHUB, ENTRY_BANK],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );

    const run = await runCli(
      [NODE, fixturePath, join(fixtureDir, "env.json"), "[]"],
      { entryId: ENTRY_BANK.id }
    );

    expect(run.code).toBe(1);
    expect(run.code).not.toBe(ENTRY_SCOPE_EXIT_CODE);
    expect(run.stderr).toContain(`entry ${ENTRY_BANK.id} not allowed for this command`);
  });
});

describe("vaultkeepr-agent — absolute invariant: no value ever reaches a stream", () => {
  it("keeps stdout and stderr free of any value in every path", async () => {
    const outPath = join(fixtureDir, "env.json");
    const envKey = envKeyForEntry(ENTRY_GITHUB.id);
    const scenarios: { name: string; run: () => Promise<RunOutcome> }[] = [];

    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );

    scenarios.push({
      name: "success",
      run: () =>
        runCli([NODE, fixturePath, outPath, JSON.stringify([envKey]), "0"], {
          useRealProcess: true
        })
    });
    scenarios.push({
      name: "refused binary",
      run: () => runCli(["/bin/sh", "-c", "true"])
    });
    scenarios.push({
      name: "refused arguments",
      run: () => runCli([NODE, fixturePath, outPath, JSON.stringify([envKey])])
    });
    scenarios.push({
      name: "refused entry",
      run: () =>
        runCli([NODE, fixturePath, outPath, "[]"], { entryId: ENTRY_BANK.id })
    });
    scenarios.push({
      name: "unknown binary",
      run: () => runCli(["no-such-binary-anywhere"])
    });
    scenarios.push({
      name: "empty command",
      run: () => runCli([])
    });

    for (const scenario of scenarios) {
      const result = await scenario.run();
      expectNoSecret(result.stdout);
      expectNoSecret(result.stderr);
    }

    // The journal written by the successful run is value-free too.
    expectNoSecret(await readFile(configPaths(configDir).logPath, "utf8"));
  });
});

describe("vaultkeepr-agent — the get subcommand is gone", () => {
  function captureProcessStreams() {
    const stdout: string[] = [];
    const stderr: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
      stdout.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: unknown) => {
      stderr.push(String(chunk));
      return true;
    });
    return { stdout, stderr };
  }

  it("does not advertise get in the help", () => {
    expect(USAGE).not.toMatch(/\bget\b/);
    expect(USAGE).toContain("run <cmd...>");
  });

  it("rejects the get subcommand as unknown, with a non-zero exit", async () => {
    const streams = captureProcessStreams();

    const code = await main(["get", ENTRY_GITHUB.id]);

    expect(code).toBe(2);
    expect(streams.stdout.join("")).toBe("");
    expect(streams.stderr.join("")).toContain("unknown command");
    expect(streams.stderr.join("")).not.toContain(ENTRY_GITHUB.password);
  });

  it("requires a command for run", async () => {
    const streams = captureProcessStreams();

    const code = await main(["run"]);

    expect(code).toBe(2);
    expect(streams.stderr.join("")).toContain("expects a command");
  });

  it("parses --entry and passes everything after -- verbatim (through main)", async () => {
    // `main` reads the real clock, so the mandate is issued now, not at NOW.
    await storeMandate(
      [ENTRY_GITHUB, ENTRY_BANK],
      [
        { entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] },
        { entryId: ENTRY_BANK.id, bin: NODE, argvPrefix: [fixturePath] }
      ],
      undefined,
      Date.now()
    );

    const outPath = join(fixtureDir, "env.json");
    const githubKey = envKeyForEntry(ENTRY_GITHUB.id);
    const bankKey = envKeyForEntry(ENTRY_BANK.id);
    const streams = captureProcessStreams();
    const previousDir = process.env.VK_AGENT_CONFIG_DIR;
    process.env.VK_AGENT_CONFIG_DIR = configDir;

    try {
      const code = await main([
        "run",
        "--entry",
        ENTRY_BANK.id,
        "--",
        NODE,
        fixturePath,
        outPath,
        JSON.stringify([githubKey, bankKey])
      ]);

      expect(code, streams.stderr.join("") || streams.stdout.join("")).toBe(0);
      expect(streams.stdout.join("")).toBe("");
      expect(streams.stderr.join("")).toBe("");

      const observed = JSON.parse(await readFile(outPath, "utf8")) as {
        env: Record<string, string | null>;
        vkKeys: string[];
      };
      expect(observed.env[bankKey]).toBe(ENTRY_BANK.password);
      expect(observed.env[githubKey]).toBeNull();
      expect(observed.vkKeys).toEqual([bankKey]);
    } finally {
      if (previousDir === undefined) {
        delete process.env.VK_AGENT_CONFIG_DIR;
      } else {
        process.env.VK_AGENT_CONFIG_DIR = previousDir;
      }
    }
  });
});

describe("vaultkeepr-agent list", () => {
  it("shows ids, labels, expiries and the allowlist without ever exposing a value", async () => {
    await storeMandate(
      [ENTRY_GITHUB, ENTRY_BANK],
      [
        { entryId: ENTRY_GITHUB.id, bin: "gh", argvPrefix: ["api"] },
        { entryId: ENTRY_BANK.id, bin: "stripe" }
      ]
    );

    const captured = captureIo();
    const listCode = await runList({
      configDir,
      io: captured.io,
      now: () => NOW
    });

    expect(listCode).toBe(0);
    const output = captured.stdout.join("");
    expect(output).toContain(ENTRY_GITHUB.id);
    expect(output).toContain("GitHub");
    expect(output).toContain(ENTRY_BANK.id);
    expect(output).toContain("Banque");
    expect(output).toContain("hermes");
    expect(output).toContain("gh api");
    expect(output).toContain("stripe");
    expectNoSecret(output);
  });

  it("prints a copy-pastable SHORT prefix for every scoped entry", async () => {
    await storeMandate(
      [ENTRY_GITHUB, ENTRY_BANK],
      [
        { entryId: ENTRY_GITHUB.id, bin: "gh", argvPrefix: ["api"] },
        { entryId: ENTRY_BANK.id, bin: "stripe" }
      ]
    );

    const captured = captureIo();
    expect(await runList({ configDir, io: captured.io, now: () => NOW })).toBe(0);
    const output = captured.stdout.join("");

    expect(output).toContain("SHORT");
    expect(output).toMatch(/entry-gi\s+entry-github\s+GitHub\b/);
    expect(output).toMatch(/entry-ba\s+entry-bank\s+Banque\b/);
    expect(output).toContain("--entry takes the full ID or the SHORT prefix");
    expectNoSecret(output);
  });

  it("extends the SHORT prefix when two entries would share it", async () => {
    const DUP_A: VaultEntry = { ...ENTRY_GITHUB, id: "dup-prefix-aaaa", password: "dup-secret-a" };
    const DUP_B: VaultEntry = { ...ENTRY_BANK, id: "dup-prefix-bbbb", password: "dup-secret-b" };
    await storeMandate([DUP_A, DUP_B]);

    const captured = captureIo();
    expect(await runList({ configDir, io: captured.io, now: () => NOW })).toBe(0);
    const output = captured.stdout.join("");

    expect(output).toMatch(/dup-prefix-a\s+dup-prefix-aaaa/);
    expect(output).toMatch(/dup-prefix-b\s+dup-prefix-bbbb/);
    expect(output).not.toContain("dup-secret-a");
    expect(output).not.toContain("dup-secret-b");
  });

  it("keeps the JSON output free of secrets too and carries the allowlist", async () => {
    await storeMandate(
      [ENTRY_BANK],
      [{ entryId: ENTRY_BANK.id, bin: "gh", argvPrefix: ["api"] }]
    );

    const captured = captureIo();
    const code = await runList({
      json: true,
      configDir,
      io: captured.io,
      now: () => NOW
    });

    expect(code).toBe(0);
    const raw = captured.stdout.join("");
    expectNoSecret(raw);
    expect(raw).not.toContain("password");

    const parsed = JSON.parse(raw) as {
      mandate: { agent: string; expiresAt: number };
      entries: {
        id: string;
        label: string;
        expiresAt: number | null;
        allowedCommands: { bin: string; argvPrefix?: string[] }[];
      }[];
    };
    expect(parsed.mandate.agent).toBe("hermes");
    expect(parsed.mandate.expiresAt).toBeGreaterThan(NOW);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.id).toBe(ENTRY_BANK.id);
    expect(parsed.entries[0]?.label).toBe("Banque");
    expect(parsed.entries[0]?.allowedCommands).toEqual([
      { bin: "gh", argvPrefix: ["api"] }
    ]);
  });

  it("lists the rule domain prefixes, in plain and JSON output", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [
        {
          entryId: ENTRY_GITHUB.id,
          bin: "vaultkeepr-agent-http",
          allowedUrlPrefixes: ["https://api.github.com"]
        }
      ]
    );

    const plain = captureIo();
    const plainCode = await runList({ configDir, io: plain.io, now: () => NOW });
    expect(plainCode).toBe(0);
    const text = plain.stdout.join("");
    expect(text).toContain("ALLOWED DOMAINS");
    expect(text).toContain("https://api.github.com");
    expect(text).not.toContain("no restriction");
    expectNoSecret(text);

    const json = captureIo();
    const jsonCode = await runList({
      json: true,
      configDir,
      io: json.io,
      now: () => NOW
    });
    expect(jsonCode).toBe(0);
    const raw = json.stdout.join("");
    expectNoSecret(raw);
    const parsed = JSON.parse(raw) as {
      entries: {
        id: string;
        allowedUrlPrefixes: string[];
        allowedCommands: { bin: string; allowedUrlPrefixes?: string[] }[];
      }[];
    };
    expect(parsed.entries[0]?.allowedUrlPrefixes).toEqual(["https://api.github.com"]);
    expect(parsed.entries[0]?.allowedCommands[0]?.allowedUrlPrefixes).toEqual([
      "https://api.github.com"
    ]);
  });

  it("shows `aucune restriction` for a mandate issued without domain prefixes", async () => {
    await storeMandate([ENTRY_BANK], [{ entryId: ENTRY_BANK.id, bin: "stripe" }]);

    const captured = captureIo();
    const code = await runList({ configDir, io: captured.io, now: () => NOW });

    expect(code).toBe(0);
    const text = captured.stdout.join("");
    expect(text).toContain("no restriction");
    expectNoSecret(text);
  });

  it("fails cleanly on an expired mandate", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      undefined,
      1000,
      NOW - 40 * 24 * 60 * 60 * 1000
    );

    const captured = captureIo();
    const code = await runList({ configDir, io: captured.io, now: () => NOW });

    expect(code).toBe(1);
    expect(captured.stderr.join("")).toContain("mandate expired");
  });
});

describe("vaultkeeper-agent — mandate staleness warnings", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  it("warns on `list` when the entry changed after issuance", async () => {
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: "gh" }]);
    await writeVaultSummary(
      [
        {
          id: ENTRY_GITHUB.id,
          label: "GitHub",
          url: ENTRY_GITHUB.url,
          modifiedAt: NOW + DAY_MS
        }
      ],
      NOW + DAY_MS
    );

    const captured = captureIo();
    const code = await runList({ configDir, io: captured.io, now: () => NOW + 2 * DAY_MS });

    expect(code).toBe(0);
    const text = captured.stdout.join("");
    expect(text).toContain("\"GitHub\" modified on");
    expect(text).toContain("re-issue from the phone");
    expectNoSecret(text);
  });

  it("stays silent on `list` when the snapshot matches the vault", async () => {
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: "gh" }]);
    await writeVaultSummary([
      {
        id: ENTRY_GITHUB.id,
        label: "GitHub",
        url: ENTRY_GITHUB.url,
        modifiedAt: NOW - DAY_MS
      }
    ]);

    const captured = captureIo();
    const code = await runList({ configDir, io: captured.io, now: () => NOW + DAY_MS });

    expect(code).toBe(0);
    const text = captured.stdout.join("");
    expect(text).not.toContain("⚠");
    expect(text).not.toContain("modified on");
  });

  it("renders the findings in `list --json` under `warnings`", async () => {
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: "gh" }]);
    await writeVaultSummary([
      {
        id: ENTRY_GITHUB.id,
        label: "GitHub",
        url: "https://github.example",
        modifiedAt: NOW + DAY_MS
      }
    ]);

    const captured = captureIo();
    const code = await runList({
      json: true,
      configDir,
      io: captured.io,
      now: () => NOW + 2 * DAY_MS
    });

    expect(code).toBe(0);
    const raw = captured.stdout.join("");
    expectNoSecret(raw);
    const parsed = JSON.parse(raw) as {
      warnings: { kind: string; entryId?: string; label?: string; message: string }[];
    };
    const kinds = parsed.warnings.map((warning) => warning.kind).sort();
    expect(kinds).toEqual(["entry-modified", "url-changed"]);
    for (const warning of parsed.warnings) {
      expect(warning.message).toContain("GitHub");
    }
  });

  it("warns on `run` but still executes the command", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );
    await writeVaultSummary([
      {
        id: ENTRY_GITHUB.id,
        label: "GitHub",
        url: ENTRY_GITHUB.url,
        modifiedAt: NOW + DAY_MS
      }
    ]);

    const outPath = join(fixtureDir, "env.json");
    const run = await runCli([NODE, fixturePath, outPath, "[]", "0"]);

    expect(run.code).toBe(0);
    expect(run.spawnCalls).toHaveLength(1);
    expect(run.stderr).toContain("\"GitHub\" modified on");
    expect(run.stdout).not.toContain("⚠");
    expectNoSecret(run.stderr);
  });

  it("warns when the mandate is close to expiry", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: "gh" }],
      10 * DAY_MS
    );

    const captured = captureIo();
    const code = await runList({
      configDir,
      io: captured.io,
      now: () => NOW + 5 * DAY_MS
    });

    expect(code).toBe(0);
    expect(captured.stdout.join("")).toContain("expires on");
    expect(captured.stdout.join("")).toContain("5 days left");
  });

  it("stays silent when this machine holds no vault summary", async () => {
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: "gh" }]);

    const captured = captureIo();
    const code = await runList({ configDir, io: captured.io, now: () => NOW });

    expect(code).toBe(0);
    expect(captured.stdout.join("")).not.toContain("⚠");
  });
});

describe("allowlist helpers", () => {
  it("derives a stable environment key from an entry id", () => {
    expect(envKeyForEntry("entry-github")).toBe("VK_AGENT_ENTRY_GITHUB");
    expect(envKeyForEntry("Entry.Bank 2")).toBe("VK_AGENT_ENTRY_BANK_2");
    expect(() => envKeyForEntry("---")).toThrow(/unusable/);
  });

  it("derives the URL-allowlist key under the same stripped prefix", () => {
    expect(urlAllowKeyForEntry("entry-github")).toBe(
      "VK_AGENT_URLALLOW_ENTRY_GITHUB"
    );
    expect(urlAllowKeyForEntry("entry-github")).toMatch(/^VK_AGENT_/);
  });

  it("resolves a binary through PATH and refuses an unknown one", () => {
    const pathEnv = process.env.PATH ?? "";
    expect(resolveBinPath(NODE, pathEnv)).toBe(NODE);
    expect(resolveBinPath("definitely-not-a-binary", pathEnv)).toBeNull();
    expect(resolveBinPath("", pathEnv)).toBeNull();
  });
});

describe("vaultkeepr-agent pin — binary identity", () => {
  async function writeExecutable(path: string, body: string): Promise<void> {
    await writeFile(path, body, "utf8");
    await chmod(path, 0o755);
  }

  it("refuses an allowlisted binary with no pin and never spawns it", async () => {
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );
    await rm(configPaths(configDir).pinsPath);

    const outPath = join(fixtureDir, "unpinned.json");
    const run = await runCli([NODE, fixturePath, outPath, "[]"]);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("binary identity is not pinned");
    expect(run.stderr).toContain("vaultkeepr-agent pin");
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses a pinned binary whose content changed", async () => {
    const fakeBin = join(fixtureDir, "fake-tool");
    await writeExecutable(fakeBin, "#!/bin/sh\nexit 0\n");
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: fakeBin }]);
    const pinned = await runPin({
      bin: fakeBin,
      configDir,
      pathEnv: process.env.PATH ?? "",
      io: { out: () => {}, err: () => {} }
    });
    expect(pinned).toBe(0);

    await writeExecutable(fakeBin, "#!/bin/sh\nexit 1\n");
    const run = await runCli([fakeBin]);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain("binary identity mismatch");
    expect(run.spawnCalls).toHaveLength(0);
    expectNoSecret(run.stdout + run.stderr);
  });

  it("refuses a PATH substitution of a pinned bare binary name", async () => {
    const trustedDir = join(fixtureDir, "bin-trusted");
    const evilDir = join(fixtureDir, "bin-evil");
    await mkdir(trustedDir, { recursive: true });
    await mkdir(evilDir, { recursive: true });
    const trusted = join(trustedDir, "vk-tool");
    const evil = join(evilDir, "vk-tool");
    await writeExecutable(trusted, "#!/bin/sh\nexit 0\n");
    await writeExecutable(evil, "#!/bin/sh\nexit 0\n");
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: "vk-tool" }]);

    const trustedPath = `${trustedDir}:/usr/bin:/bin`;
    const pinned = await runPin({
      bin: "vk-tool",
      configDir,
      pathEnv: trustedPath,
      io: { out: () => {}, err: () => {} }
    });
    expect(pinned).toBe(0);

    const run = await runCli(["vk-tool"], {
      env: { PATH: `${evilDir}:${trustedPath}`, HOME: process.env.HOME ?? "" }
    });
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("binary identity is not pinned");
    expect(run.spawnCalls).toHaveLength(0);

    const ok = await runCli(["vk-tool"], {
      env: { PATH: trustedPath, HOME: process.env.HOME ?? "" }
    });
    expect(ok.code).toBe(0);
    expect(ok.spawnCalls).toHaveLength(1);
    expect(ok.spawnCalls[0]?.cmd).toBe(resolveBinPath(trusted, trustedPath));
  });

  it("pins canonical path identity and reports updates without printing secrets", async () => {
    const fakeBin = join(fixtureDir, "upgrade-tool");
    await writeExecutable(fakeBin, "#!/bin/sh\nexit 0\n");
    const captured = captureIo();
    const first = await runPin({
      bin: fakeBin,
      configDir,
      pathEnv: process.env.PATH ?? "",
      io: captured.io
    });
    expect(first).toBe(0);
    const firstOut = captured.stdout.join("");
    expect(firstOut).toContain("pinned");
    expect(firstOut).toMatch(/SHA-256: [0-9a-f]{64}/);

    const second = await runPin({
      bin: fakeBin,
      configDir,
      pathEnv: process.env.PATH ?? "",
      io: { out: () => {}, err: () => {} }
    });
    expect(second).toBe(0);

    captured.stdout.length = 0;
    await writeExecutable(fakeBin, "#!/bin/sh\nexit 2\n");
    const third = await runPin({
      bin: fakeBin,
      configDir,
      pathEnv: process.env.PATH ?? "",
      io: captured.io
    });
    expect(third).toBe(0);
    expect(captured.stdout.join("")).toContain("previous SHA-256");

    const stored = parseBinPinStore(
      await readFile(configPaths(configDir).pinsPath, "utf8")
    );
    const key = Object.keys(stored.pins).find((p) => p.endsWith("upgrade-tool"));
    expect(key).toBeDefined();
    expect(() => verifyBinaryPin(key as string, stored)).not.toThrow();
    expectNoSecret(captured.stdout.join("") + captured.stderr.join(""));
  });

  it("accepts an equivalent symlink path once the resolved target is pinned", async () => {
    const link = join(fixtureDir, "node-link");
    await symlink(NODE, link);
    await storeMandate(
      [ENTRY_GITHUB],
      [{ entryId: ENTRY_GITHUB.id, bin: NODE, argvPrefix: [fixturePath] }]
    );
    const canonical = resolveBinPath(NODE, process.env.PATH ?? "");
    expect(canonical).not.toBeNull();

    const run = await runCli([link, fixturePath, join(fixtureDir, "link.json"), "[]"]);
    expect(run.code).toBe(0);
    expect(run.spawnCalls).toHaveLength(1);
    expect(run.spawnCalls[0]?.cmd).toBe(canonical);
  });

  it("refuses a malformed pin store instead of treating it as empty", async () => {
    const fakeBin = join(fixtureDir, "malformed-tool");
    await writeExecutable(fakeBin, "#!/bin/sh\nexit 0\n");
    await storeMandate([ENTRY_GITHUB], [{ entryId: ENTRY_GITHUB.id, bin: fakeBin }]);
    await writeFile(configPaths(configDir).pinsPath, "{not-json", "utf8");

    const run = await runCli([fakeBin]);
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("binary pin store is not valid JSON");
    expect(run.spawnCalls).toHaveLength(0);

    expect(() => parseBinPinStore('{"version":1,"pins":{"/bin/x":{"sha256":"short"}}}')).toThrow(/invalid format/);
    expect(() => parseBinPinStore('{"version":2,"pins":{}}')).toThrow(/invalid format/);
    expect(() => parseBinPinStore('{"version":1,"pins":{"relative":{"sha256":"' + "a".repeat(64) + '"}}}')).toThrow(/invalid format/);
  });
});
