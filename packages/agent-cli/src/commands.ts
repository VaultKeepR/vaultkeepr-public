import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import {
  openAgentMandate,
  type AgentMandateFile,
  type AgentMandatePayload,
  type AgentMandateRequest,
  type VaultEntry
} from "@vaultkeepr/core";
import {
  selectInjections,
  resolveBinPath,
  shortEntryId,
  urlAllowKeyForEntry,
  ENTRY_SCOPE_EXIT_CODE,
  EntryScopeError,
  type MandateInjection
} from "./allowlist";
import { agentConfigDir, configPaths, ensurePrivateDir } from "./config";
import {
  loadBinPinStore,
  pinBinary,
  verifyBinaryPin
} from "./bin-pins";
import {
  entryExpiresAt,
  entryLabel,
  openStoredMandate,
  saveMandate
} from "./mandate-store";
import {
  detectMandateFindings,
  findingToJson,
  readVaultSummary,
  vaultConfigDir,
  type MandateFinding
} from "./staleness";
import { renderTerminalQr } from "./qr";
import {
  DEFAULT_API_BASE,
  appendAccessLog,
  createHttpTransport,
  extractMandateFile,
  generateAgentKeypair,
  makePairUri,
  type FetchLike,
  type PairSessionCreated,
  type PairStatus
} from "./transport";

export interface CommandIO {
  out(text: string): void;
  err(text: string): void;
}

/** Human CLI identity passphrase: must never reach an allowed subprocess. */
const IDENTITY_PASSPHRASE_ENV = "VK_IDENTITY_PASSPHRASE";

export const defaultIO: CommandIO = {
  out: (text) => {
    process.stdout.write(text);
  },
  err: (text) => {
    process.stderr.write(text);
  }
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatDate(ms: number): string {
  return new Date(ms).toISOString();
}

function formatDaysLeft(expiresAt: number, now: number): string {
  const days = Math.floor((expiresAt - now) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "less than a day";
  return `${days} day${days > 1 ? "s" : ""}`;
}

/**
 * Local mandate-versus-vault comparison. Reading the summary never throws: an
 * unpaired machine simply yields the expiry warning, exactly like before.
 */
async function collectFindings(
  payload: AgentMandatePayload,
  vaultDir: string | undefined,
  at: number
): Promise<MandateFinding[]> {
  const summary = await readVaultSummary(vaultDir ?? vaultConfigDir());
  return detectMandateFindings(payload, summary, at);
}

export interface InitCommandOptions {
  apiBase?: string;
  /** Accepted for the CLI contract; the phone decides the mandate TTL (P3). */
  ttlDays?: number;
  /**
   * Optional mandate request (option A). When present it travels with the pair
   * session so the phone pre-fills its emission screen; the phone still signs
   * the mandate, this process never seals one.
   */
  request?: AgentMandateRequest;
  configDir?: string;
  fetchImpl?: FetchLike;
  io?: CommandIO;
  renderQr?: (uri: string) => Promise<string>;
  pollIntervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  deviceName?: string;
}

/** `vaultkeepr-agent init`: pair, receive the mandate, store key + mandate. */
export async function runInit(
  options: InitCommandOptions = {}
): Promise<number> {
  const io = options.io ?? defaultIO;
  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const pollIntervalMs = options.pollIntervalMs ?? 1500;
  const apiBase = options.apiBase ?? DEFAULT_API_BASE;
  const dir = options.configDir ?? agentConfigDir();
  const paths = configPaths(dir);
  const renderQr = options.renderQr ?? renderTerminalQr;
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const deviceName = options.deviceName ?? "VaultKeepR agent CLI";

  if (options.ttlDays !== undefined) {
    io.err(
      "note: --ttl-days is ignored, the mandate lifetime is decided by the phone.\n"
    );
  }

  const transport = createHttpTransport(apiBase, fetchImpl);
  const keypair = generateAgentKeypair();
  const request = options.request;

  let session: PairSessionCreated;
  try {
    session = await transport.createSession(keypair.publicKeyHex, deviceName, request);
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  const uri = makePairUri(session.sessionId, keypair.publicKeyHex);

  io.out(
    request === undefined ? "VaultKeepR agent mandate\n" : "VaultKeepR mandate request\n"
  );
  io.out(`API: ${apiBase}\n`);
  if (request !== undefined) {
    const ids = request.entries
      .map((entry) => `${entry.entryId.slice(0, 8)} (${entry.bin})`)
      .join(", ");
    io.out(`Request: ${request.entries.length} entry(ies) · ${request.ttlDays} day(s)\n`);
    io.out(`  ${ids}\n`);
  }
  io.out(`Pairing URI: ${uri}\n`);
  const qr = await renderQr(uri);
  if (qr.trim() !== "") io.out(`${qr.replace(/\s*$/, "\n")}`);
  io.out(
    request === undefined
      ? "Scan this QR from VaultKeepR on your phone, then choose the mandate entries.\n"
      : "Scan this QR from VaultKeepR on your phone: the request pre-fills the emission screen, confirm it on the phone (it remains the only signer).\n"
  );
  io.out(`Waiting for the mandate (session valid until ${formatDate(session.expiresAt)})…\n`);

  const maxPolls =
    Math.max(1, Math.ceil((session.expiresAt - now()) / pollIntervalMs)) + 2;

  let mandate: AgentMandateFile;
  for (let attempt = 0; ; attempt++) {
    if (attempt >= maxPolls || now() > session.expiresAt) {
      io.err("error: pairing session expired, no mandate received.\n");
      return 1;
    }

    let status: PairStatus | null;
    try {
      status = await transport.pollStatus(session.sessionId);
    } catch (error) {
      io.err(`error: ${errorMessage(error)}\n`);
      return 1;
    }

    if (!status) {
      io.err("error: pairing session not found, expired or already consumed.\n");
      return 1;
    }

    if (status.completed) {
      try {
        mandate = extractMandateFile(status, keypair.privateKey);
      } catch (error) {
        io.err(`error: ${errorMessage(error)}\n`);
        return 1;
      }
      break;
    }

    await sleep(pollIntervalMs);
  }

  let payload: AgentMandatePayload;
  try {
    // Round-trip check before writing anything: wrong key or expired mandate
    // must leave no file behind.
    payload = openAgentMandate(mandate, keypair.privateKey, { now: now() });
  } catch (error) {
    io.err(`error: received mandate refused (${errorMessage(error)}).\n`);
    return 1;
  }

  try {
    await ensurePrivateDir(dir);
    await saveMandate(dir, mandate, keypair.privateKey);
  } catch (error) {
    io.err(`error: cannot write the configuration (${errorMessage(error)}).\n`);
    return 1;
  }

  io.out("\nMandate received.\n");
  io.out(`Agent: ${payload.agent}\n`);
  io.out(
    `Entries: ${payload.scope.entries.length} — expires on ${formatDate(payload.expiresAt)} (in ${formatDaysLeft(payload.expiresAt, now())}).\n`
  );
  io.out(`Configuration written to ${dir} (mandate.json, agent-key.json, mode 600).\n`);
  io.out(`Access log: ${paths.logPath}\n`);
  return 0;
}

export type SpawnLike = (
  command: string,
  args: readonly string[],
  options: SpawnOptions
) => ChildProcess;

export interface RunCommandOptions {
  /** Command to execute: `[bin, ...args]`, exactly as typed. */
  argv: string[];
  /** Restrict the injection to this entry id. */
  entryId?: string;
  configDir?: string;
  io?: CommandIO;
  now?: () => number;
  /**
   * Directory holding the human client's local vault summary
   * (`vault-summary.json`); defaults to `VK_CONFIG_DIR` or
   * `~/.config/vaultkeeper`. Absent file means "not paired here": no warning.
   */
  vaultDir?: string;
  /** Base environment; defaults to `process.env` (tests inject it). */
  env?: NodeJS.ProcessEnv;
  spawnImpl?: SpawnLike;
}

/** Entry values are injected through the environment, never argv. */
function injectedValue(entry: VaultEntry): string {
  if (typeof entry.password !== "string" || entry.password === "") {
    throw new Error(`entry ${entry.id} has no value to inject`);
  }
  return entry.password;
}

/**
 * Builds the child environment: the caller's environment minus every
 * `VK_AGENT_*` key it may carry (so a stale or forged variable cannot stand in
 * for an injected value), plus one variable per allowlisted entry.
 */
function buildChildEnv(
  baseEnv: NodeJS.ProcessEnv,
  payload: AgentMandatePayload,
  injections: MandateInjection[]
): NodeJS.ProcessEnv {
  const childEnv: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (key.startsWith("VK_AGENT_") || key === IDENTITY_PASSPHRASE_ENV) continue;
    childEnv[key] = value;
  }
  for (const injection of injections) {
    const entry = payload.entries.find(
      (candidate) => candidate.id === injection.entryId
    );
    if (!entry) {
      throw new Error(`entry ${injection.entryId} missing from the mandate`);
    }
    childEnv[injection.envKey] = injectedValue(entry);
    // The rule's domain allowlist travels beside the value, under the same
    // stripped `VK_AGENT_` prefix, so the broker can enforce it.
    if (injection.allowedUrlPrefixes !== undefined) {
      childEnv[urlAllowKeyForEntry(injection.entryId)] = JSON.stringify(
        injection.allowedUrlPrefixes
      );
    }
  }
  return childEnv;
}

/**
 * `vaultkeepr-agent run <cmd...> [--entry <id>]`: executes the command with
 * the allowlisted entry values in its environment only.
 *
 * Nothing is printed about the values: not on success, not on refusal, not on
 * a spawn error. The journal records the command and the environment keys.
 */
export async function runCommand(
  options: RunCommandOptions
): Promise<number> {
  const io = options.io ?? defaultIO;
  const now = options.now ?? Date.now;
  const dir = options.configDir ?? agentConfigDir();
  const paths = configPaths(dir);
  const baseEnv = options.env ?? process.env;
  const spawnImpl: SpawnLike = options.spawnImpl ?? spawn;

  if (options.argv.length === 0) {
    io.err("error: run expects a command to execute\n");
    return 2;
  }

  let payload: AgentMandatePayload;
  try {
    payload = await openStoredMandate(dir, now());
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  // Snapshot drift and expiry warnings: local comparison only, several lines
  // on stderr, and the command still runs (the mandate stays authoritative).
  const at = now();
  for (const finding of await collectFindings(payload, options.vaultDir, at)) {
    io.err(`${finding.message}\n`);
  }

  const pathEnv = baseEnv.PATH ?? baseEnv.Path ?? "";
  let injections: MandateInjection[];
  let binPath: string;
  try {
    // Resolve once, reuse the same absolute path for the allowlist comparison,
    // the pin verification and the spawn target.
    const resolvedBin = resolveBinPath(options.argv[0], pathEnv);
    injections = selectInjections({
      payload,
      argv: options.argv,
      entryId: options.entryId,
      pathEnv,
      resolvedBinPath: resolvedBin
    });
    if (resolvedBin === null) {
      throw new Error(`binary not found: ${options.argv[0]}`);
    }
    binPath = resolvedBin;
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    // A wrong --entry handle is the caller's mistake, not a mandate refusal:
    // separate exit code so a script can tell the two apart.
    return error instanceof EntryScopeError ? ENTRY_SCOPE_EXIT_CODE : 1;
  }

  let childEnv: NodeJS.ProcessEnv;
  try {
    childEnv = buildChildEnv(baseEnv, payload, injections);
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  try {
    // Journal before spawning: an attempt to use a value is worth recording
    // even if the command then fails. The line carries keys, never values.
    await appendAccessLog(paths.logPath, {
      ts: now(),
      cmd: [...options.argv],
      envKeys: injections.flatMap((injection) =>
        injection.allowedUrlPrefixes === undefined
          ? [injection.envKey]
          : [injection.envKey, urlAllowKeyForEntry(injection.entryId)]
      )
    });
  } catch (error) {
    io.err(`error: access log not written (${errorMessage(error)})\n`);
    return 1;
  }

  // Verify the pinned binary identity immediately before spawning: this reads
  // the file content right before spawnImpl, with no await in between. The
  // known TOCTOU window is the residual one documented in README.md.
  try {
    const pinStore = await loadBinPinStore(paths.pinsPath);
    verifyBinaryPin(binPath, pinStore);
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  return await new Promise<number>((resolve) => {
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      resolve(code);
    };

    let child: ChildProcess;
    try {
      child = spawnImpl(binPath, options.argv.slice(1), {
        env: childEnv,
        // Inherited stdio: the CLI neither buffers nor reprints the command's
        // output, so it cannot echo a stray value back itself.
        stdio: "inherit"
      });
    } catch (error) {
      io.err(`error: execution impossible (${errorMessage(error)})\n`);
      finish(1);
      return;
    }

    child.on("error", (error) => {
      io.err(`error: execution impossible (${errorMessage(error)})\n`);
      finish(1);
    });
    child.on("exit", (code, signal) => {
      if (typeof code === "number") {
        finish(code);
        return;
      }
      io.err(`error: command interrupted${signal ? ` (${signal})` : ""}\n`);
      finish(1);
    });
  });
}

export interface PinCommandOptions {
  /** Binary name (PATH lookup) or path to pin. */
  bin: string;
  configDir?: string;
  /** PATH used to resolve a bare binary name; defaults to process.env.PATH. */
  pathEnv?: string;
  io?: CommandIO;
}

/**
 * `vaultkeepr-agent pin <bin>`: records the SHA-256 identity of the resolved
 * binary in `bin-pins.json` (mode 600). Explicit owner opt-in required before
 * `run` will execute an allowlisted binary.
 */
export async function runPin(options: PinCommandOptions): Promise<number> {
  const io = options.io ?? defaultIO;
  const dir = options.configDir ?? agentConfigDir();
  const pathEnv = options.pathEnv ?? process.env.PATH ?? process.env.Path ?? "";
  try {
    const result = await pinBinary({ configDir: dir, bin: options.bin, pathEnv });
    if (!result.updated && result.previousSha256 !== undefined) {
      io.out(
        `already pinned ${result.path}\nSHA-256: ${result.sha256}\n`
      );
      return 0;
    }
    io.out(`pinned ${result.path}\nSHA-256: ${result.sha256}\n`);
    if (result.previousSha256 !== undefined) {
      io.out(`previous SHA-256: ${result.previousSha256}\n`);
    }
    return 0;
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }
}

export interface ListCommandOptions {
  json?: boolean;
  configDir?: string;
  io?: CommandIO;
  now?: () => number;
  /** Directory of the human client's vault summary; see {@link RunCommandOptions}. */
  vaultDir?: string;
}

interface ListedCommandRule {
  bin: string;
  argvPrefix?: string[];
  /** Domain allowlist attached to this rule; absent means no restriction. */
  allowedUrlPrefixes?: string[];
}

interface ListedEntry {
  id: string;
  /** Copy-pastable `--entry` handle (8 chars, extended if ambiguous). */
  shortId: string;
  label: string;
  url: string | null;
  expiresAt: number | null;
  /** Approved commands for this entry. Rule names only, never a value. */
  allowedCommands: ListedCommandRule[];
  /**
   * Union of the rule domain allowlists for this entry. Empty means no
   * restriction at all (a mandate issued before the field existed).
   */
  allowedUrlPrefixes: string[];
}

/** `vaultkeepr-agent list`: ids, labels, expiries, allowlist. Never a secret. */
export async function runList(options: ListCommandOptions = {}): Promise<number> {
  const io = options.io ?? defaultIO;
  const now = options.now ?? Date.now;
  const dir = options.configDir ?? agentConfigDir();

  let payload: AgentMandatePayload;
  try {
    payload = await openStoredMandate(dir, now());
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  const rules = payload.scope.allowedCommands ?? [];
  const findings = await collectFindings(payload, options.vaultDir, now());
  const scopedIds = payload.scope.entries;
  const entries: ListedEntry[] = payload.scope.entries.map((id) => {
    const entryRules = rules.filter((rule) => rule.entryId === id);
    const allowedCommands = entryRules
      .map((rule) => ({
        bin: rule.bin,
        ...(rule.argvPrefix === undefined
          ? {}
          : { argvPrefix: [...rule.argvPrefix] }),
        ...(rule.allowedUrlPrefixes === undefined
          ? {}
          : { allowedUrlPrefixes: [...rule.allowedUrlPrefixes] })
      }));
    // Entry-level view of the domain allowlist: every prefix one of its rules
    // carries. Prefixes are not secrets, so they can be listed.
    const allowedUrlPrefixes: string[] = [];
    for (const rule of entryRules) {
      for (const prefix of rule.allowedUrlPrefixes ?? []) {
        if (!allowedUrlPrefixes.includes(prefix)) allowedUrlPrefixes.push(prefix);
      }
    }
    const entry = payload.entries.find((candidate) => candidate.id === id);
    if (!entry) {
      return {
        id,
        shortId: shortEntryId(id, scopedIds),
        label: "(entry missing from the mandate)",
        url: null,
        expiresAt: null,
        allowedCommands,
        allowedUrlPrefixes
      };
    }
    return {
      id: entry.id,
      shortId: shortEntryId(entry.id, scopedIds),
      label: entryLabel(entry),
      url: entry.url || null,
      expiresAt: entryExpiresAt(entry),
      allowedCommands,
      allowedUrlPrefixes
    };
  });

  if (options.json) {
    io.out(
      `${JSON.stringify(
        {
          mandate: {
            agent: payload.agent,
            issuedAt: payload.issuedAt,
            expiresAt: payload.expiresAt
          },
          warnings: findings.map(findingToJson),
          entries
        },
        null,
        2
      )}\n`
    );
    return 0;
  }

  io.out(`Agent mandate "${payload.agent}"\n`);
  io.out(
    `Expires on ${formatDate(payload.expiresAt)} (in ${formatDaysLeft(payload.expiresAt, now())}).\n`
  );
  if (findings.length > 0) {
    io.out("\n");
    for (const finding of findings) io.out(`${finding.message}\n`);
    io.out("\n");
  }
  io.out(`${entries.length} ${entries.length === 1 ? "entry" : "entries"} in scope:\n`);

  if (entries.length === 0) {
    io.out("  (no entry)\n");
    return 0;
  }

  const idWidth = Math.max(2, ...entries.map((entry) => entry.id.length));
  const shortWidth = Math.max(5, ...entries.map((entry) => entry.shortId.length));
  const labelWidth = Math.max(5, ...entries.map((entry) => entry.label.length));

  const formatRules = (entry: ListedEntry): string =>
    entry.allowedCommands.length === 0
      ? "-"
      : entry.allowedCommands
          .map((rule) =>
            rule.argvPrefix === undefined || rule.argvPrefix.length === 0
              ? rule.bin
              : `${rule.bin} ${rule.argvPrefix.join(" ")}`
          )
          .join(", ");
  const commandWidth = Math.max(10, ...entries.map((entry) => formatRules(entry).length));
  const NO_RESTRICTION = "no restriction";
  const formatPrefixes = (entry: ListedEntry): string =>
    entry.allowedUrlPrefixes.length === 0
      ? NO_RESTRICTION
      : entry.allowedUrlPrefixes.join(", ");
  const prefixWidth = Math.max(
    12,
    NO_RESTRICTION.length,
    ...entries.map((entry) => formatPrefixes(entry).length)
  );

  io.out(
    `${"SHORT".padEnd(shortWidth)}  ${"ID".padEnd(idWidth)}  ${"NAME".padEnd(labelWidth)}  ${"EXPIRES".padEnd(20)}  ${"ALLOWED COMMANDS".padEnd(commandWidth)}  ALLOWED DOMAINS\n`
  );
  for (const entry of entries) {
    const expiry = entry.expiresAt === null ? "-" : formatDate(entry.expiresAt);
    io.out(
      `${entry.shortId.padEnd(shortWidth)}  ${entry.id.padEnd(idWidth)}  ${entry.label.padEnd(labelWidth)}  ${expiry.padEnd(20)}  ${formatRules(entry).padEnd(commandWidth)}  ${formatPrefixes(entry).padEnd(prefixWidth)}\n`
    );
  }
  io.out(
    "\n--entry takes the full ID or the SHORT prefix (copy it as is); labels cannot be resolved here, the agent never reads the vault.\n"
  );
  return 0;
}
