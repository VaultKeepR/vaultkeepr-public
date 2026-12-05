import { envKeyForEntry } from "@vaultkeepr/agent-cli";

/**
 * Forged outbound header. This is the ONLY place the value is turned into a
 * header; the returned object is handed straight to `fetch` and never printed.
 */
export interface ForgedHeader {
  name: string;
  value: string;
}

/**
 * Default prefix: a bearer token for `authorization`, nothing for an
 * API-specific header (`x-api-key`, …).
 */
export function defaultPrefixFor(headerName: string): string {
  return headerName.trim().toLowerCase() === "authorization" ? "Bearer " : "";
}

export interface ForgeHeaderOptions {
  entryId: string;
  /** Header name to forge. */
  header: string;
  /** Explicit prefix; `undefined` uses {@link defaultPrefixFor}. */
  prefix?: string;
  /** Environment the value is read from — `VK_AGENT_<ID>` injected by the CLI. */
  env: NodeJS.ProcessEnv;
}

/**
 * Reads `VK_AGENT_<ID>` from the environment and builds the header. The value
 * exists only inside the child process environment (the CLI strips inherited
 * `VK_AGENT_*` before injecting), so a missing variable means the command was
 * not launched through an authorising mandate. The error never carries a value.
 */
export function forgeHeader(options: ForgeHeaderOptions): ForgedHeader {
  const envKey = envKeyForEntry(options.entryId);
  const secret = options.env[envKey];
  if (typeof secret !== "string" || secret === "") {
    throw new Error(
      `no value injected for ${options.entryId}: run this command through "vaultkeepr-agent run"`
    );
  }
  const prefix = options.prefix ?? defaultPrefixFor(options.header);
  return { name: options.header, value: `${prefix}${secret}` };
}
