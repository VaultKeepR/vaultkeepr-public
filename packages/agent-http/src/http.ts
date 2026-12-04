import {
  agentConfigDir,
  configPaths,
  defaultIO,
  urlAllowKeyForEntry,
  type CommandIO
} from "@vaultkeepr/agent-cli";
import { urlMatchesAllowedPrefixes } from "@vaultkeepr/core";
import { parseHttpArgs } from "./args";
import { forgeHeader, type ForgedHeader } from "./header";
import { appendHttpAccessLog, redactedUrl } from "./audit";

/**
 * HTTP broker for an agent mandate.
 *
 * Launched as a child of `vaultkeepr-agent run`, it finds the value the CLI
 * injected in `VK_AGENT_<ID>`, forges the requested header and sends the
 * request. The value is used only as a header on the outbound request: it is
 * never written to stdout/stderr, never appears in argv and never lands in the
 * journal. Only the API response body is exposed to the caller.
 */

export type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

/** Methods accepted as `<MÉTHODE>`. TRACE/CONNECT are refused. */
const ALLOWED_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS"
]);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Loopback: the only place a plain-http request may carry a value. */
export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "::1" || /^127\./.test(host);
}

/**
 * Refuses anything that would send the value in clear over the network. HTTPS
 * is always allowed; plain HTTP only towards the loopback interface (the local
 * mock/dev API).
 */
export function assertAllowedUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URL invalide");
  }
  if (parsed.protocol === "https:") return parsed;
  if (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)) {
    return parsed;
  }
  throw new Error(
    "refused: a value can only be sent over https (or http to the loopback)"
  );
}

/**
 * Reads the mandatory domain allowlist the CLI injected beside the value, from
 * `VK_AGENT_URLALLOW_<ID>`. Returns `null` when the mandate rule carried no
 * restriction (the broker's default: any https host). An unreadable or
 * unknown-shaped value throws, so the broker fails closed instead of allowing.
 * The value never enters the returned array — only the domains do.
 */
export function readAllowedUrlPrefixes(
  env: NodeJS.ProcessEnv,
  entryId: string
): string[] | null {
  const raw = env[urlAllowKeyForEntry(entryId)];
  if (typeof raw !== "string" || raw === "") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("allowed-domain list unreadable in the mandate");
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length === 0 ||
    !parsed.every((prefix) => typeof prefix === "string" && prefix.trim() !== "")
  ) {
    throw new Error("invalid allowed-domain list in the mandate");
  }
  return parsed as string[];
}

export interface HttpCommandOptions {
  /** Arguments after the program name, exactly as typed. */
  argv: string[];
  /** Environment to read the value from. Defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
  io?: CommandIO;
  fetchImpl?: FetchLike;
  now?: () => number;
  /** Journal path override (tests). Defaults to the CLI's `access.log`. */
  logPath?: string;
  /** Config dir override (tests) used to derive the journal path. */
  configDir?: string;
}

/**
 * Runs one brokered request. Exit codes: 0 on a 2xx response, 1 on a refused or
 * failed request, 2 on a usage error. Response body goes to stdout, the status
 * line to stderr — never the value.
 */
export async function runHttpCommand(
  options: HttpCommandOptions
): Promise<number> {
  const io = options.io ?? defaultIO;
  const now = options.now ?? Date.now;
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);

  const parsed = parseHttpArgs(options.argv);
  if (parsed.error) {
    io.err(`error: ${parsed.error}\n`);
    return 2;
  }

  const method = (parsed.method as string).toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    io.err(`error: method not allowed: ${parsed.method}\n`);
    return 2;
  }

  let url: URL;
  try {
    url = assertAllowedUrl(parsed.url as string);
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  let header: ForgedHeader;
  try {
    header = forgeHeader({
      entryId: parsed.entryId as string,
      header: parsed.header,
      prefix: parsed.prefix,
      env
    });
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  const logPath =
    options.logPath ??
    configPaths(options.configDir ?? agentConfigDir(env)).logPath;

  // Mandatory domain allowlist from the mandate rule, injected beside the value
  // under `VK_AGENT_URLALLOW_<ID>`. Absent means unrestricted, exactly like
  // mandates issued before this field existed.
  let allowedUrlPrefixes: string[] | null;
  try {
    allowedUrlPrefixes = readAllowedUrlPrefixes(env, parsed.entryId as string);
  } catch (error) {
    io.err(`error: ${errorMessage(error)}\n`);
    return 1;
  }

  if (
    allowedUrlPrefixes !== null &&
    !urlMatchesAllowedPrefixes(parsed.url as string, allowedUrlPrefixes)
  ) {
    // Record the refusal before dropping the request: the journal is the only
    // trace, and a journal that cannot be written still fails closed.
    try {
      await appendHttpAccessLog(logPath, {
        ts: now(),
        kind: "http",
        entryId: parsed.entryId as string,
        method,
        url: redactedUrl(parsed.url as string),
        refused: true
      });
    } catch (error) {
      io.err(`error: access log not written (${errorMessage(error)})\n`);
      return 1;
    }
    io.err("refused: URL outside the domains allowed by the mandate\n");
    return 1;
  }

  try {
    // Journal before sending: an attempt to use a value is worth recording even
    // if the request then fails. A journal that cannot be written fails closed.
    await appendHttpAccessLog(logPath, {
      ts: now(),
      kind: "http",
      entryId: parsed.entryId as string,
      method,
      url: redactedUrl(parsed.url as string)
    });
  } catch (error) {
    io.err(`error: access log not written (${errorMessage(error)})\n`);
    return 1;
  }

  const headers: Record<string, string> = { [header.name]: header.value };
  if (parsed.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Awaited<ReturnType<FetchLike>>;
  try {
    response = await fetchImpl(url.toString(), {
      method,
      headers,
      ...(parsed.body === undefined ? {} : { body: parsed.body })
    });
  } catch (error) {
    io.err(`error: request impossible (${errorMessage(error)})\n`);
    return 1;
  }

  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    io.err(`error: response unreadable (${errorMessage(error)})\n`);
    return 1;
  }

  // Status on stderr, body on stdout: the caller sees the API response only.
  io.err(`HTTP ${response.status} ${method} ${url.toString()}\n`);
  io.out(text === "" || text.endsWith("\n") ? text : `${text}\n`);
  return response.ok ? 0 : 1;
}
