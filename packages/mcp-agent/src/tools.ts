import {
  DEFAULT_MAX_OUTPUT_CHARS,
  DEFAULT_RUN_TIMEOUT_MS,
  type CliResult,
  type RunCliOptions
} from "./runner.js";
import { redactValues } from "./redact.js";

/**
 * Tool bodies, separated from the MCP registration so they can be tested with
 * an injected runner (no server, no transport, no real CLI).
 */

export type CliRunner = (options: RunCliOptions) => Promise<CliResult>;

/** One entry as printed by `vaultkeepr-agent list --json` (no value). */
export interface MandateEntry {
  id: string;
  shortId: string;
  label: string;
  url: string | null;
  expiresAt: number | null;
  allowedCommands: Array<{
    bin: string;
    argvPrefix?: string[];
    allowedUrlPrefixes?: string[];
  }>;
  allowedUrlPrefixes: string[];
}

export interface MandateListing {
  mandate: {
    agent: string;
    issuedAt: number;
    expiresAt: number;
  };
  warnings: unknown[];
  entries: MandateEntry[];
}

export interface ListResult {
  ok: boolean;
  exitCode: number;
  listing?: MandateListing;
  /** Raw stdout when it is not valid JSON (older CLI, unexpected output). */
  raw?: string;
  /** CLI stderr, which carries refusals such as "no mandate on this machine". */
  error?: string;
}

/**
 * Read-only: the mandate scope as the CLI prints it.
 * Never returns a value, because the CLI never prints one.
 */
export async function listMandate(
  run: CliRunner,
  options: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}
): Promise<ListResult> {
  const result = await run({
    args: ["list", "--json"],
    env: options.env,
    timeoutMs: options.timeoutMs ?? 30_000
  });

  if (result.exitCode !== 0) {
    return {
      ok: false,
      exitCode: result.exitCode,
      error: (result.stderr || result.stdout).trim()
    };
  }

  try {
    return {
      ok: true,
      exitCode: 0,
      listing: JSON.parse(result.stdout) as MandateListing
    };
  } catch {
    return { ok: true, exitCode: 0, raw: result.stdout.trim() };
  }
}

export interface RunAllowedInput {
  /** Command and arguments, exactly as the caller typed them. */
  argv: string[];
  /** Optional entry id or unambiguous prefix. */
  entryId?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxOutputChars?: number;
  /**
   * Values the caller already knows and wants stripped from the output.
   * The server never has them (it never decrypts the mandate): it passes an
   * empty list, and says so in `redaction`.
   */
  knownSecrets?: readonly string[];
}

export interface RunAllowedResult {
  ok: boolean;
  exitCode: number;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  truncated: { stdout: boolean; stderr: boolean };
  /** What the redaction pass could do, stated explicitly in the result. */
  redaction: {
    applied: boolean;
    knownValues: number;
    /** Always true: the server does not know the injected values. */
    residualRisk: true;
  };
}

/**
 * Runs an allowlisted command through the CLI.
 *
 * The MCP server never decides what is allowed: the CLI checks the mandate's
 * allowlist and fails closed, and its exit code is returned unchanged. Values
 * travel in the child environment only; this process never holds them.
 */
export async function runAllowed(
  run: CliRunner,
  input: RunAllowedInput
): Promise<RunAllowedResult> {
  if (input.argv.length === 0 || input.argv[0] === "") {
    return {
      ok: false,
      exitCode: 2,
      signal: null,
      timedOut: false,
      stdout: "",
      stderr: "error: run expects a command to execute",
      truncated: { stdout: false, stderr: false },
      redaction: { applied: false, knownValues: 0, residualRisk: true }
    };
  }

  const args = [
    "run",
    ...(input.entryId ? ["--entry", input.entryId] : []),
    "--",
    ...input.argv
  ];

  const result = await run({
    args,
    env: input.env,
    timeoutMs: input.timeoutMs ?? DEFAULT_RUN_TIMEOUT_MS,
    maxOutputChars: input.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS
  });

  const known = (input.knownSecrets ?? []).filter((value) => value.length > 0);
  return {
    ok: result.exitCode === 0,
    exitCode: result.exitCode,
    signal: result.signal,
    timedOut: result.timedOut,
    stdout: redactValues(result.stdout, known),
    stderr: redactValues(result.stderr, known),
    truncated: result.truncated,
    redaction: {
      applied: known.length > 0,
      knownValues: known.length,
      residualRisk: true
    }
  };
}
