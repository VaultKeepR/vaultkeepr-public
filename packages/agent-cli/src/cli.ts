import { readFileSync } from "node:fs";
import { parseAgentMandateRequest } from "@vaultkeepr/core";
import { runCommand, runInit, runList, runPin } from "./commands";

export const USAGE = `vaultkeepr-agent — VaultKeepR agent mandate

Usage:
  vaultkeepr-agent init [--ttl-days N] [--api <url>]
      Generates a P256 key pair, prints the vk-pair:// URI and a terminal QR,
      waits for the mandate sent by the phone and stores it in
      ~/.config/vaultkeepr-agent/ (mode 600).

  vaultkeepr-agent mandate --request-file <path> [--api <url>]
      Terminal-driven variant of init: the request (entries, binary,
      domains, lifetime) written in <path> travels with the pair session,
      the phone pre-fills its emission screen, Justin confirms and signs.
      The phone remains the only signer: this binary seals nothing.

  vaultkeepr-agent run <cmd...> [--entry <entryId|prefix>]
      Runs <cmd> with the mandate-allowed values injected into its environment
      (VK_AGENT_<ENTRY>). No value is printed nor passed as an argument.
      --entry takes the full entry ID or an unambiguous ID prefix (as printed
      in the SHORT column of "vaultkeepr-agent list"); a label is refused with
      a message listing the entries in scope: the agent never reads the vault.
      Separator "--": everything after it is forwarded verbatim.
      Warns (without blocking) when the locally synced vault diverges from
      the mandate: entry changed or deleted since emission, URL changed, or
      mandate close to expiry.

  vaultkeepr-agent list [--json]
      Lists the mandate entries: SHORT prefix (copy-pastable --entry handle),
      IDs, labels, expiries, allowed commands and allowed domains (URL
      prefixes). Never a value.
      Shows the same staleness and divergence warnings.

  vaultkeepr-agent pin <bin>
      Records the SHA-256 identity of the binary <bin> resolves to (PATH
      lookup + realpath) in ~/.config/vaultkeepr-agent/bin-pins.json (mode
      600). "run" refuses any allowlisted binary that is unpinned or whose
      content no longer matches its pin. Re-run "pin" after a legitimate
      upgrade.

Options:
  --entry <id|prefix>      Restricts injection to this entry (run).
  --ttl-days N             Requested lifetime (the phone decides, the CLI ignores it).
  --request-file <path>    Mandate request JSON attached to the QR (mandate).
  --api <url>              Pair API base (default: https://app.vaultkeepr.xyz).
  --json                   JSON output (list).
  -h, --help               This help.
`;

interface ParsedArgs {
  positional: string[];
  flags: Set<string>;
  values: Map<string, string>;
  error?: string;
}

const FLAGS = new Set(["--json", "-h", "--help"]);
const VALUED = new Set(["--ttl-days", "--api", "--request-file"]);

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags = new Set<string>();
  const values = new Map<string, string>();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (FLAGS.has(arg)) {
      flags.add(arg);
      continue;
    }
    if (VALUED.has(arg)) {
      const value = argv[i + 1];
      if (typeof value !== "string" || value.startsWith("--")) {
        return { positional, flags, values, error: `${arg} attend une valeur` };
      }
      values.set(arg, value);
      i++;
      continue;
    }
    if (arg.startsWith("-")) {
      return { positional, flags, values, error: `option inconnue : ${arg}` };
    }
    positional.push(arg);
  }

  return { positional, flags, values };
}

interface ParsedRunArgs {
  cmd: string[];
  entryId?: string;
  error?: string;
}

/**
 * `run` owns the argument list of the command it executes, so only `--entry`
 * is interpreted before the `--` separator; everything else is passed through
 * verbatim, flags included.
 */
function parseRunArgs(argv: string[]): ParsedRunArgs {
  const cmd: string[] = [];
  let entryId: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      cmd.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "--entry") {
      const value = argv[i + 1];
      if (typeof value !== "string" || value === "") {
        return { cmd, error: "--entry expects an entry id" };
      }
      entryId = value;
      i++;
      continue;
    }
    if (arg.startsWith("--entry=")) {
      const value = arg.slice("--entry=".length);
      if (value === "") {
        return { cmd, error: "--entry expects an entry id" };
      }
      entryId = value;
      continue;
    }
    cmd.push(arg);
  }

  return { cmd, entryId };
}

function parseTtlDays(raw: string | undefined): number | undefined | null {
  if (raw === undefined) return undefined;
  if (!/^[0-9]+$/.test(raw)) return null;
  const days = Number.parseInt(raw, 10);
  return days > 0 ? days : null;
}

function parseApiBase(raw: string | undefined): string | undefined | null {
  if (raw === undefined) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export async function main(argv: string[]): Promise<number> {
  const command = argv[0];

  if (!command || command === "-h" || command === "--help" || command === "help") {
    process.stdout.write(USAGE);
    return command ? 0 : 1;
  }

  if (command === "run") {
    const parsedRun = parseRunArgs(argv.slice(1));
    if (parsedRun.error) {
      process.stderr.write(`error: ${parsedRun.error}\n\n${USAGE}`);
      return 2;
    }
    if (parsedRun.cmd.length === 0) {
      process.stderr.write(
        "error: run expects a command to execute\n\n" + USAGE
      );
      return 2;
    }
    return await runCommand({ argv: parsedRun.cmd, entryId: parsedRun.entryId });
  }

  const parsed = parseArgs(argv.slice(1));
  if (parsed.error) {
    process.stderr.write(`error: ${parsed.error}\n\n${USAGE}`);
    return 2;
  }
  if (parsed.flags.has("-h") || parsed.flags.has("--help")) {
    process.stdout.write(USAGE);
    return 0;
  }

  if (command === "init") {
    if (parsed.positional.length > 0) {
      process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
      return 2;
    }
    const ttlDays = parseTtlDays(parsed.values.get("--ttl-days"));
    if (ttlDays === null) {
      process.stderr.write("error: --ttl-days expects a positive number of days\n");
      return 2;
    }
    const apiBase = parseApiBase(parsed.values.get("--api"));
    if (apiBase === null) {
      process.stderr.write("error: --api expects a valid http(s) URL\n");
      return 2;
    }
    return await runInit({ apiBase, ttlDays });
  }

  if (command === "mandate") {
    if (parsed.positional.length > 0) {
      process.stderr.write(`erreur : argument inattendu : ${parsed.positional[0]}\n`);
      return 2;
    }
    const apiBase = parseApiBase(parsed.values.get("--api"));
    if (apiBase === null) {
      process.stderr.write("erreur : --api attend une URL http(s) valide\n");
      return 2;
    }
    const requestFile = parsed.values.get("--request-file");
    if (!requestFile) {
      process.stderr.write("erreur : mandate attend --request-file <chemin>\n");
      return 2;
    }
    let raw: string;
    try {
      raw = readFileSync(requestFile, "utf8");
    } catch {
      process.stderr.write(`erreur : demande de mandat illisible : ${requestFile}\n`);
      return 2;
    }
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      process.stderr.write("erreur : demande de mandat invalide (JSON)\n");
      return 2;
    }
    const request = parseAgentMandateRequest(json);
    if (request === null) {
      process.stderr.write("erreur : demande de mandat invalide (format)\n");
      return 2;
    }
    return await runInit({ apiBase, request });
  }

  if (command === "list") {
    if (parsed.positional.length > 0) {
      process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
      return 2;
    }
    return await runList({ json: parsed.flags.has("--json") });
  }

  if (command === "pin") {
    if (parsed.positional.length !== 1) {
      process.stderr.write("error: pin expects exactly one binary\n");
      return 2;
    }
    return await runPin({ bin: parsed.positional[0] });
  }

  process.stderr.write(`error: unknown command: ${command}\n\n${USAGE}`);
  return 2;
}
