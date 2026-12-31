import { spawn } from "node:child_process";
import { IDENTITY_PASSPHRASE_ENV } from "./identity";

/**
 * `vaultkeepr agent <sous-commande>`: single entry point of the agent family.
 *
 * The models stay separated (README): the vault client (human) delegates to
 * the agent binaries instead of reimplementing them. `mandate` is the one
 * exception handled in-process, because it needs the vault to resolve entries;
 * it still hands the QR/wait loop to `vaultkeepr-agent mandate`.
 */

export interface AgentIO {
  out(text: string): void;
  err(text: string): void;
}

export const AGENT_SUBCOMMANDS = ["init", "list", "run", "http", "mandate"] as const;
export type AgentSubcommand = (typeof AGENT_SUBCOMMANDS)[number];

/**
 * Binary candidates. The family is spelled `vaultkeepr` (Justin's decision);
 * the current tree still exports `vaultkeeper-*`, so both spellings are tried
 * and the env override wins. One entry point, no duplicated agent logic.
 */
const AGENT_BIN_CANDIDATES = ["vaultkeepr-agent", "vaultkeeper-agent"];
const AGENT_HTTP_BIN_CANDIDATES = ["vaultkeepr-agent-http", "vaultkeeper-agent-http"];

export interface AgentBinaries {
  agent: string;
  http: string;
}

export function resolveAgentBinaries(env: NodeJS.ProcessEnv = process.env): AgentBinaries {
  const agentOverride = env.VK_AGENT_BIN?.trim();
  const httpOverride = env.VK_AGENT_HTTP_BIN?.trim();
  return {
    agent: agentOverride && agentOverride !== "" ? agentOverride : AGENT_BIN_CANDIDATES[0],
    http: httpOverride && httpOverride !== "" ? httpOverride : AGENT_HTTP_BIN_CANDIDATES[0]
  };
}

export function agentBinaryCandidates(
  env: NodeJS.ProcessEnv = process.env,
  kind: "agent" | "http" = "agent"
): string[] {
  const override = kind === "agent" ? env.VK_AGENT_BIN?.trim() : env.VK_AGENT_HTTP_BIN?.trim();
  if (override !== undefined && override !== "") return [override];
  return kind === "agent" ? AGENT_BIN_CANDIDATES : AGENT_HTTP_BIN_CANDIDATES;
}

function agentCandidates(env: NodeJS.ProcessEnv, kind: "agent" | "http"): string[] {
  return agentBinaryCandidates(env, kind);
}

/** Spawned child exit code, or null when no candidate binary exists at all. */
export async function spawnAgentBinary(
  candidates: string[],
  argv: string[],
  env: NodeJS.ProcessEnv = process.env
): Promise<number | null> {
  for (const bin of candidates) {
    const result = await new Promise<number | "missing">((resolve) => {
      let settled = false;
      const finish = (value: number | "missing") => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      let child;
      try {
        child = spawn(bin, argv, { stdio: "inherit", env });
      } catch (error) {
        finish((error as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : 1);
        return;
      }
      child.once("error", (error: NodeJS.ErrnoException) => {
        finish(error.code === "ENOENT" ? "missing" : 1);
      });
      child.once("close", (code, signal) => {
        finish(code ?? (signal ? 1 : 0));
      });
    });
    if (result !== "missing") return result;
  }
  return null;
}

function delegateFor(subcommand: "init" | "list" | "run" | "http"): "agent" | "http" {
  return subcommand === "http" ? "http" : "agent";
}

export interface AgentDispatchOptions {
  /** Arguments after `vaultkeepr agent`, subcommand first. */
  argv: string[];
  io: AgentIO;
  env?: NodeJS.ProcessEnv;
}

/**
 * Delegates `init|list|run|http` to the agent binaries. `mandate` is refused
 * here: the vault client handles it (it needs the vault) and then delegates
 * the QR/wait loop to `vaultkeepr-agent mandate`.
 */
export async function runAgentDispatch(options: AgentDispatchOptions): Promise<number> {
  const io = options.io;
  const env = options.env ?? process.env;
  const [subcommand, ...rest] = options.argv;

  if (subcommand === undefined || subcommand === "-h" || subcommand === "--help" || subcommand === "help") {
    io.out(agentUsage());
    return subcommand === undefined ? 1 : 0;
  }

  if (!(AGENT_SUBCOMMANDS as readonly string[]).includes(subcommand)) {
    io.err(`error: unknown agent subcommand: ${subcommand}\n\n${agentUsage()}`);
    return 2;
  }

  if (subcommand === "mandate") {
    io.err(
      "error: `agent mandate` runs from the vault client, which resolves the entries\n"
    );
    return 2;
  }

  const kind = delegateFor(subcommand as "init" | "list" | "run" | "http");
  // The agent family is mandate-scoped and has no business receiving the
  // human identity's passphrase: never forward it to the delegated binary.
  const childEnv = { ...env };
  delete childEnv[IDENTITY_PASSPHRASE_ENV];
  const code = await spawnAgentBinary(
    agentCandidates(env, kind),
    [subcommand, ...rest],
    childEnv
  );
  if (code === null) {
    io.err(
      kind === "agent"
        ? "error: vaultkeepr-agent not found in the PATH (install the @vaultkeepr/agent-cli package)\n"
        : "error: vaultkeepr-agent-http not found in the PATH (install the @vaultkeepr/agent-http package)\n"
    );
    return 127;
  }
  return code;
}

export function agentUsage(): string {
  return `vaultkeepr agent — the agent family, a single entry point

Usage:
  vaultkeepr agent init [--ttl-days N] [--api <url>]
      Creates the pair session, prints the QR, waits for the mandate signed
      by the phone and stores it (delegates to vaultkeepr-agent init).

  vaultkeepr agent list [--json]
      Mandate entries, binaries and allowed domains (never a value).

  vaultkeepr agent run [--entry <id>] -- <cmd...>
      Runs <cmd> with the allowed values in its environment.

  vaultkeepr agent http [--entry <id>] -- <method> <url>
      HTTP request through the broker (delegates to vaultkeepr-agent-http).

  vaultkeepr agent mandate --entry <id|label> [--entry …] --bin <name>
                           [--ttl-days N] [--prefixes <url,…>] [--api <url>]
      Pre-filled mandate request: the QR carries the request (entries, binary,
      domains, lifetime), the phone pre-fills its emission screen and Justin
      confirms. The phone remains the only signer; the CLI seals nothing.
      --prefixes default: the service URL origin of each entry.

Binaries: vaultkeepr-agent and vaultkeepr-agent-http (overrides:
VK_AGENT_BIN, VK_AGENT_HTTP_BIN).
`;
}