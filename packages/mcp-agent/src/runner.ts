import { spawn } from "node:child_process";

/**
 * Spawns the `vaultkeepr-agent` CLI as a child process.
 *
 * Why a child process and not the CLI's exported functions: `runCommand` from
 * `@vaultkeepr/agent-cli` builds the child environment in *its* memory, so
 * importing it would place the secret inside the MCP server. Delegating to the
 * CLI binary keeps the value out of this process entirely, which is the
 * threat-model property the CLI was designed for.
 */

/** Default binary name; `VK_AGENT_CLI_BIN` overrides it (tests, custom paths). */
export const DEFAULT_CLI_BIN = "vaultkeepr-agent";
export const CLI_BIN_ENV = "VK_AGENT_CLI_BIN";

/** Per-stream output cap returned to the model. */
export const DEFAULT_MAX_OUTPUT_CHARS = 8_000;
/** Default wall-clock limit for a `run` invocation. */
export const DEFAULT_RUN_TIMEOUT_MS = 120_000;

export interface Truncated {
  stdout: boolean;
  stderr: boolean;
}

export interface CliResult {
  /** Process exit code; -1 when the process was killed by a signal. */
  exitCode: number;
  /** Signal that ended the process, if any. */
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  truncated: Truncated;
  /** True when the timeout killed the process. */
  timedOut: boolean;
}

export interface RunCliOptions {
  /** Binary to execute; defaults to VK_AGENT_CLI_BIN or "vaultkeepr-agent". */
  bin?: string;
  /** Arguments passed verbatim to the CLI. */
  args: string[];
  /** Base environment; defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxOutputChars?: number;
  /** Working directory for the child. */
  cwd?: string;
}

export function resolveCliBin(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[CLI_BIN_ENV]?.trim();
  return override && override.length > 0 ? override : DEFAULT_CLI_BIN;
}

function clip(
  text: string,
  max: number
): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const marker = `\n[truncated: ${text.length - max} more characters]`;
  return { text: text.slice(0, max) + marker, truncated: true };
}

/**
 * Runs the CLI and captures both streams. Values are never placed in `args`:
 * the CLI injects them into the child's environment itself.
 */
export async function runCli(options: RunCliOptions): Promise<CliResult> {
  const bin = options.bin ?? resolveCliBin(options.env);
  const max = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_RUN_TIMEOUT_MS;

  return await new Promise<CliResult>((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const child = spawn(bin, options.args, {
      env: options.env ?? process.env,
      cwd: options.cwd,
      stdio: ["ignore", "pipe", "pipe"]
    });

    const finish = (
      exitCode: number,
      signal: NodeJS.Signals | null
    ): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const out = clip(stdout, max);
      const err = clip(stderr, max);
      resolve({
        exitCode,
        signal,
        stdout: out.text,
        stderr: err.text,
        truncated: { stdout: out.truncated, stderr: err.truncated },
        timedOut
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
      // A command that spawned its own children can keep our pipes open after
      // the kill: close our side so the timeout result is not delayed.
      child.stdout?.destroy();
      child.stderr?.destroy();
    }, timeoutMs);

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    // Bound what is kept in memory even if the child floods: stop appending
    // once the cap is far exceeded, the clip above reports the loss.
    const hardCap = max * 4;
    child.stdout?.on("data", (chunk: string) => {
      if (stdout.length < hardCap) stdout += chunk;
    });
    child.stderr?.on("data", (chunk: string) => {
      if (stderr.length < hardCap) stderr += chunk;
    });

    child.on("error", (error) => {
      stderr += `${error.message}\n`;
      finish(-1, null);
    });
    // On timeout, resolve as soon as the process itself exits: waiting for the
    // stdio to drain would let a lingering grandchild hold the call open.
    child.on("exit", (code, signal) => {
      if (timedOut) finish(code ?? -1, signal);
    });
    child.on("close", (code, signal) => finish(code ?? -1, signal));
  });
}
