import { accessSync, constants, realpathSync } from "node:fs";
import { delimiter, join } from "node:path";
import type { AgentMandatePayload } from "@vaultkeepr/core";
import { entryLabel } from "./mandate-store";

/**
 * Allowlist enforcement for `vaultkeepr-agent run`.
 *
 * The mandate carries the rules (`scope.allowedCommands`); this module decides
 * which entries a given command may receive. It never reads an entry value: it
 * only returns entry ids and the environment keys they will be mapped to, so a
 * secret cannot leak through a return value by accident.
 */

/** One entry that a command is allowed to receive. Never carries the value. */
export interface MandateInjection {
  entryId: string;
  /** The rule that unlocked it (`bin` as written in the mandate). */
  bin: string;
  /** Environment key of the value inside the child process. */
  envKey: string;
  /**
   * Domain allowlist attached to the matched rule, copied verbatim. Absent
   * means the rule carries no restriction (the broker's default behaviour).
   */
  allowedUrlPrefixes?: string[];
}

export const ENV_KEY_PREFIX = "VK_AGENT_";

/**
 * Secondary environment key carrying a rule's URL allowlist to the HTTP broker.
 * It shares the `VK_AGENT_` prefix on purpose: `buildChildEnv` strips every
 * `VK_AGENT_*` variable inherited from the caller before injecting, so a forged
 * allowlist cannot survive into the child.
 */
export const URL_ALLOW_KEY_PREFIX = "VK_AGENT_URLALLOW_";

function isExecutableFile(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function canonicalPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/**
 * Resolves a binary the way a shell would: PATH lookup for a bare name, direct
 * path otherwise, then realpath so `/bin/sh` and `/usr/bin/sh` compare equal.
 * Returns `null` when nothing executable matches.
 */
export function resolveBinPath(bin: string, pathEnv: string): string | null {
  if (bin === "") return null;
  if (bin.includes("/")) {
    return isExecutableFile(bin) ? canonicalPath(bin) : null;
  }
  for (const dir of pathEnv.split(delimiter)) {
    if (dir === "") continue;
    const candidate = join(dir, bin);
    if (isExecutableFile(candidate)) return canonicalPath(candidate);
  }
  return null;
}

/**
 * Environment key carrying one entry's value: `VK_AGENT_<ID_SNAKE_UPPER>`.
 * Derived from the entry id alone, so a value never enters argv or a log line.
 */
export function envKeyForEntry(entryId: string): string {
  return `${ENV_KEY_PREFIX}${normaliseEntryId(entryId)}`;
}

/**
 * Environment key carrying one entry's URL allowlist to the HTTP broker:
 * `VK_AGENT_URLALLOW_<ID_SNAKE_UPPER>`. Same normalisation as the value key so
 * the broker can derive it from the entry id alone.
 */
export function urlAllowKeyForEntry(entryId: string): string {
  return `${URL_ALLOW_KEY_PREFIX}${normaliseEntryId(entryId)}`;
}

/**
 * Uppercases an entry id and turns every run of other characters into one
 * underscore. Character by character, not with `replace(/[^A-Z0-9]+/g, "_")`
 * and `replace(/^_+|_+$/g, "")`: those are the shapes CodeQL reports as a
 * polynomial run on library input (js/polynomial-redos).
 */
function normaliseEntryId(entryId: string): string {
  const upper = entryId.toUpperCase();
  let normalised = "";
  let pendingSeparator = false;
  for (let i = 0; i < upper.length; i++) {
    const code = upper.charCodeAt(i);
    const isUsable = (code >= 65 && code <= 90) || (code >= 48 && code <= 57);
    if (!isUsable) {
      pendingSeparator = normalised !== "";
      continue;
    }
    if (pendingSeparator) {
      normalised += "_";
      pendingSeparator = false;
    }
    normalised += upper[i];
  }
  if (normalised === "") {
    throw new Error(
      "entry id unusable for an environment variable"
    );
  }
  return normalised;
}

function matchesArgvPrefix(args: string[], prefix: string[] | undefined): boolean {
  if (prefix === undefined) return true;
  if (args.length < prefix.length) return false;
  return prefix.every((expected, index) => args[index] === expected);
}

/** Length of the copy-pastable `--entry` handle printed by `list`. */
export const SHORT_ENTRY_ID_LENGTH = 8;

/**
 * Short form of a scoped entry id: the first 8 characters, extended only as far
 * as needed to stay unambiguous. `list` prints it so the caller can copy a
 * handle that `--entry` resolves without the full id.
 */
export function shortEntryId(id: string, otherIds: readonly string[]): string {
  let length = Math.min(SHORT_ENTRY_ID_LENGTH, id.length);
  while (
    length < id.length &&
    otherIds.some(
      (other) => other !== id && other.slice(0, length) === id.slice(0, length)
    )
  ) {
    length++;
  }
  return id.slice(0, length);
}

/**
 * `--entry` did not designate exactly one entry of the mandate's scope. Kept
 * distinct from the "in scope but not allowed for this command" refusal so
 * `run` can report a different exit code: a wrong handle is the caller's
 * mistake, not a mandate decision.
 */
export class EntryScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EntryScopeError";
  }
}

/** Exit code of `vaultkeepr-agent run` when `--entry` is not a scoped entry. */
export const ENTRY_SCOPE_EXIT_CODE = 3;

function scopedEntryLine(payload: AgentMandatePayload, id: string): string {
  const entry = payload.entries.find((candidate) => candidate.id === id);
  const label = entry === undefined ? "(entry missing from the mandate)" : entryLabel(entry);
  const others = payload.scope.entries.filter((candidate) => candidate !== id);
  return `${shortEntryId(id, others)} (${label})`;
}

function notInScopeMessage(payload: AgentMandatePayload, value: string): string {
  const ids = payload.scope.entries;
  const covered =
    ids.length === 0
      ? "(no entry)"
      : ids.map((id) => scopedEntryLine(payload, id)).join(", ");
  // Deliberately verbose: the agent never reads the vault, so a label cannot
  // be resolved here and the message must say where the ids come from.
  return [
    `entry "${value}" is not in this mandate's scope.`,
    `The mandate covers: ${covered}.`,
    "Use the entry ID (vaultkeepr list --kind api shows IDs); labels cannot be",
    "resolved here because the agent never reads the vault."
  ].join("\n");
}

/**
 * Resolves the raw `--entry` value against the mandate's own scope: an exact
 * id, or an unambiguous id prefix (the same shape the human `get` accepts).
 * Labels are NOT resolved — this process has no vault.
 */
export function resolveScopedEntryId(
  payload: AgentMandatePayload,
  value: string
): string {
  const needle = value.trim();
  if (needle === "") {
    throw new EntryScopeError("entry id is empty");
  }

  const ids = payload.scope.entries;
  if (ids.includes(needle)) return needle;

  const lower = needle.toLowerCase();
  const prefixed = ids.filter((id) => id.toLowerCase().startsWith(lower));
  if (prefixed.length === 1) return prefixed[0];

  if (prefixed.length > 1) {
    const handles = prefixed
      .map((id) => shortEntryId(id, prefixed.filter((other) => other !== id)))
      .join(", ");
    throw new EntryScopeError(
      `entry prefix "${needle}" matches ${prefixed.length} scoped entries (${handles}): use a longer prefix`
    );
  }

  throw new EntryScopeError(notInScopeMessage(payload, needle));
}

export interface SelectInjectionsOptions {
  payload: AgentMandatePayload;
  /** Full command as typed by the caller: `[bin, ...args]`. */
  argv: string[];
  /** Restrict the selection to this entry (`--entry`). */
  entryId?: string;
  /** PATH used to resolve both the command and the mandate rules. */
  pathEnv: string;
  /**
   * Already-resolved command path, when the caller resolved `argv[0]` once.
   * Avoids a second PATH lookup whose result could differ from the binary the
   * caller later verifies and spawns.
   */
  resolvedBinPath?: string | null;
}

/**
 * Picks the entries a command may receive. Refuses (throws) when the binary is
 * unknown, not allowlisted for any scoped entry, or when the command arguments
 * do not carry the mandated `argvPrefix`. Messages never contain a value.
 */
export function selectInjections(
  options: SelectInjectionsOptions
): MandateInjection[] {
  const { payload, argv, entryId, pathEnv } = options;

  const binName = argv[0];
  if (typeof binName !== "string" || binName === "") {
    throw new Error("no command to execute");
  }

  // `--entry` is resolved against the mandate's scope only: a full id or an
  // unambiguous id prefix. A label cannot be resolved here (no vault access),
  // and saying so is the whole point of EntryScopeError.
  const scopeEntryId =
    entryId === undefined ? undefined : resolveScopedEntryId(payload, entryId);

  const resolvedBin =
    options.resolvedBinPath === undefined
      ? resolveBinPath(binName, pathEnv)
      : options.resolvedBinPath;
  if (resolvedBin === null) {
    throw new Error(`binary not found: ${binName}`);
  }

  const args = argv.slice(1);
  const scoped = new Set(payload.scope.entries);
  // A rule only counts when its entry is both in scope and present in the
  // payload: the allowlist never widens the mandate on its own.
  const rules = (payload.scope.allowedCommands ?? []).filter(
    (rule) =>
      scoped.has(rule.entryId) &&
      payload.entries.some((entry) => entry.id === rule.entryId)
  );

  const candidates = rules.filter(
    (rule) => scopeEntryId === undefined || rule.entryId === scopeEntryId
  );
  const binMatched = candidates.filter(
    (rule) => resolveBinPath(rule.bin, pathEnv) === resolvedBin
  );

  const injections: MandateInjection[] = [];
  const entryIds = new Set<string>();
  const keys = new Map<string, string>();

  for (const rule of binMatched) {
    if (!matchesArgvPrefix(args, rule.argvPrefix)) continue;
    if (entryIds.has(rule.entryId)) continue;

    const envKey = envKeyForEntry(rule.entryId);
    const clash = keys.get(envKey);
    if (clash !== undefined && clash !== rule.entryId) {
      // Two distinct ids normalising to the same variable would silently
      // overwrite one value with the other.
      throw new Error(
        `environment key collision between entries ${clash} and ${rule.entryId}`
      );
    }

    keys.set(envKey, rule.entryId);
    entryIds.add(rule.entryId);
    injections.push({
      entryId: rule.entryId,
      bin: rule.bin,
      envKey,
      ...(rule.allowedUrlPrefixes === undefined
        ? {}
        : { allowedUrlPrefixes: [...rule.allowedUrlPrefixes] })
    });
  }

  if (injections.length === 0) {
    if (binMatched.length > 0) {
      throw new Error(`arguments not allowed by the mandate for ${binName}`);
    }
    if (scopeEntryId === undefined) {
      throw new Error(`command not allowed by the mandate: ${binName}`);
    }
    // The entry IS in scope here: it just carries no rule for this binary (or
    // none matching the argv prefix). Distinct from EntryScopeError on purpose.
    throw new Error(`entry ${scopeEntryId} not allowed for this command`);
  }

  return injections;
}
