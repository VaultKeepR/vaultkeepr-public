import type { Vault, VaultEntry } from "@vaultkeepr/core";
import { dirname } from "node:path";
import {
  buildAgentMandateRequest,
  defaultMandateUrlPrefixes,
  deleteVaultEntry,
  entryUrlMatchesPrefixes
} from "@vaultkeepr/core";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agentBinaryCandidates, spawnAgentBinary } from "./agent";
import { configPaths, type VaultkeeprPaths } from "./config";
import {
  accountForIdentity,
  IDENTITY_PASSPHRASE_ENV,
  loadIdentity,
  type IdentityStoreOptions,
  type PairedIdentity,
  type VaultAccount
} from "./identity";
import { cliIdentityOptions } from "./identity-cli";
import { emptyVault, loadLocalVault, saveLocalVault } from "./vault-store";
import { writeVaultSummary } from "./vault-summary";
import {
  publishVault,
  pullMerge,
  runSyncLoop,
  type SyncContext,
  type SyncState,
  type SyncTransport,
  loadSyncState
} from "./sync";
import { createHttpSyncTransport, type FetchLike } from "./transport";
import {
  buildEntry,
  ENTRY_KINDS,
  entryKind,
  entryLabel,
  entrySecret,
  filterByKind,
  findEntry,
  formHintForField,
  formValuesFromEntry,
  FORM_FIELDS,
  isEntryKind,
  KIND_LABELS,
  sortEntries,
  updateEntryFromValues,
  type EntryKind
} from "./entries";
import { copyToClipboard, type CopyResult } from "./clipboard";
import { formatDate, formatWhen, redactAddress, redactCid } from "./format";
import { t } from "./i18n";
import { VERSION } from "./version";
import { renderMiniHeader } from "./banner";
import {
  clackPrompter,
  interactiveTTY,
  plainPrompter,
  PromptCancelledError,
  type Prompter
} from "./prompts";
import {
  ask,
  colorEnabled,
  defaultIO,
  formatTable,
  palette,
  type AskOptions,
  type CliIO
} from "./ui";

export interface CommandOptions {
  configDir?: string;
  paths?: VaultkeeprPaths;
  io?: CliIO;
  fetchImpl?: FetchLike;
  now?: () => number;
  /** Injected transport (tests, mock e2e): skips the HTTP transport. */
  transport?: SyncTransport;
  askFn?: (question: string, options?: AskOptions) => Promise<string>;
  /** Injected prompt surface (tests, non-TTY scripts). */
  prompter?: Prompter;
  copy?: (text: string) => Promise<CopyResult>;
  /** Injected signing account (tests): avoids Argon2 in command tests. */
  account?: VaultAccount;
  colors?: boolean;
  /** Identity storage overrides (keychain adapter, passphrase, prompt). */
  identity?: IdentityStoreOptions;
  /** Environment source for identity storage settings. */
  env?: NodeJS.ProcessEnv;
}

interface Session {
  identity: PairedIdentity;
  paths: VaultkeeprPaths;
  io: CliIO;
  now: () => number;
  transport: SyncTransport;
  account?: VaultAccount;
  colors: boolean;
}

class NotPairedError extends Error {
  constructor() {
    super("terminal not paired: run `vaultkeepr pair`");
    this.name = "NotPairedError";
  }
}

const KIND_COLORS: Record<
  EntryKind,
  (colors: ReturnType<typeof palette>, text: string) => string
> = {
  api: (p, text) => p.magenta(text),
  login: (p, text) => p.cyan(text),
  card: (p, text) => p.yellow(text),
  identity: (p, text) => p.green(text),
  note: (p, text) => p.bold(text),
  seed: (p, text) => p.red(text),
  passkey: (p, text) => p.dim(text)
};

async function openSession(options: CommandOptions): Promise<Session> {
  const io = options.io ?? defaultIO;
  const paths = options.paths ?? configPaths(options.configDir);
  const identity = await loadIdentity(
    paths.identityPath,
    cliIdentityOptions({ identity: options.identity, env: options.env, io })
  );
  if (!identity) throw new NotPairedError();
  const now = options.now ?? Date.now;
  let account = options.account;
  let transport = options.transport;
  if (!transport) {
    account = account ?? (await accountForIdentity(identity));
    transport = createHttpSyncTransport({
      apiBase: identity.apiBase,
      account,
      fetchImpl: options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike),
      now
    });
  }
  return {
    identity,
    paths,
    io,
    now,
    transport,
    account,
    colors: options.colors ?? colorEnabled()
  };
}

function syncContext(session: Session): SyncContext {
  return {
    identity: session.identity,
    paths: session.paths,
    transport: session.transport,
    account: session.account,
    now: session.now
  };
}

interface VaultSnapshot {
  vault: Vault;
  base: Vault | null;
}

/**
 * Loads the local vault and reconciles once with the remote before acting.
 * Offline (or a refused pointer) never blocks a human command: the warning
 * names what could not be reached, the vault keeps working locally.
 */
async function openVault(
  session: Session,
  options: { offline: boolean; publishOnChange?: boolean }
): Promise<{ snapshot: VaultSnapshot; synced: boolean; notice?: string }> {
  let snapshot = (await loadLocalVault(session.paths.vaultPath, session.identity)) ?? {
    vault: emptyVault(session.now()),
    base: null
  };
  if (options.offline) return { snapshot, synced: false };
  try {
    await pullMerge(syncContext(session));
    snapshot = (await loadLocalVault(session.paths.vaultPath, session.identity)) ?? snapshot;
    return { snapshot, synced: true };
  } catch (error) {
    return {
      snapshot,
      synced: false,
      notice: `sync unavailable (${error instanceof Error ? error.message : String(error)})`
    };
  }
}

async function publishBestEffort(
  session: Session,
  vault: Vault
): Promise<{ ok: boolean; cid?: string; error?: string }> {
  try {
    const result = await publishVault(syncContext(session), vault);
    return { ok: true, cid: result.cid };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function printNotice(session: Session, notice: string | undefined): void {
  if (!notice) return;
  session.io.err(`${palette(session.colors).yellow("!")} ${notice}\n`);
}

function reportError(io: CliIO, colors: boolean, error: unknown): number {
  const message = error instanceof Error ? error.message : String(error);
  io.err(`${palette(colors).red("error")}: ${message}\n`);
  return 1;
}

export interface ListOptions extends CommandOptions {
  kind?: string;
  json?: boolean;
  offline?: boolean;
}

export async function runList(options: ListOptions = {}): Promise<number> {
  if (options.kind !== undefined && !isEntryKind(options.kind)) {
    (options.io ?? defaultIO).err(`error: --kind expects ${ENTRY_KINDS.join("|")}\n`);
    return 2;
  }
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const p = palette(session.colors);
  try {
    const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
    printNotice(session, notice);
    const kind = options.kind as EntryKind | undefined;
    const entries = sortEntries(filterByKind(snapshot.vault.entries, kind));
    if (options.json) {
      session.io.out(`${JSON.stringify(entries.map(toListJson), null, 2)}\n`);
      return 0;
    }
    if (entries.length === 0) {
      const scope = kind ? ` of kind ${kind}` : "";
      session.io.out(`${p.dim(`No entries${scope}.`)}\n`);
      return 0;
    }
    const rows = entries.map((entry) => [
      KIND_LABELS[entryKind(entry)],
      entryLabel(entry),
      entry.username || entry.url || "—",
      entry.id.slice(0, 8)
    ]);
    const table = formatTable(["Type", "Label", "Username / URL", "ID"], rows, {
      colors: session.colors,
      cellColor: {
        0: (value) => {
          const kind = ENTRY_KINDS.find((candidate) => KIND_LABELS[candidate] === value);
          return kind ? KIND_COLORS[kind](p, value) : value;
        }
      }
    });
    session.io.out(`${table}\n`);
    const state = await loadSyncState(session.paths.syncStatePath, session.identity.address);
    session.io.out(
      `${p.dim(`${entries.length} ${entries.length === 1 ? "entry" : "entries"} · last sync ${formatWhen(state.lastResolveAt, session.now())} · published ${formatWhen(state.lastPublishAt, session.now())}`)}\n`
    );
    return 0;
  } catch (error) {
    return reportError(session.io, session.colors, error);
  }
}

function toListJson(entry: VaultEntry): Record<string, string> {
  return {
    id: entry.id,
    kind: entryKind(entry),
    title: entryLabel(entry),
    username: entry.username ?? "",
    url: entry.url ?? ""
  };
}

export interface GetOptions extends CommandOptions {
  query: string;
  reveal?: boolean;
  json?: boolean;
  offline?: boolean;
  /** Destination path for the raw value (`get --write <path>`). */
  writePath?: string;
  /** Locale override for the messages printed by this command. */
  locale?: "en" | "fr";
}

export async function runGet(options: GetOptions): Promise<number> {
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const p = palette(session.colors);
  if (typeof options.query !== "string" || options.query.trim() === "") {
    session.io.err("error: get expects the name or ID of an entry\n");
    return 2;
  }
  try {
    const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
    printNotice(session, notice);
    const match = findEntry(snapshot.vault.entries, options.query);
    if (options.writePath !== undefined) {
      const secret = entrySecret(match.entry);
      if (secret === "") {
        session.io.err(`${p.yellow("!")} ${t("get.write.empty", options.locale)}\n`);
        return 1;
      }
      // The value never goes through argv or a shell: it is read from the
      // vault in this process and written straight to the file. `writeFile`
      // only applies `mode` when it CREATES the file, so the explicit chmod
      // also tightens an existing file to 600.
      await writeFile(options.writePath, secret, { encoding: "utf8", mode: 0o600 });
      await chmod(options.writePath, 0o600);
      session.io.out(`${p.green("✓")} ${t("get.write.done", options.locale, { path: options.writePath })}\n`);
      return 0;
    }
    if (options.json) {
      session.io.out(`${JSON.stringify({ ...match.entry, kind: match.kind }, null, 2)}\n`);
      return 0;
    }
    if (options.reveal) {
      session.io.out(`${entrySecret(match.entry)}\n`);
      return 0;
    }
    const secret = entrySecret(match.entry);
    if (secret === "") {
      session.io.err(`${p.yellow("!")} this entry has no secret value to copy\n`);
      return 1;
    }
    const copy = options.copy ?? ((text: string) => copyToClipboard(text));
    const result = await copy(secret);
    if (!result.ok) {
      session.io.err(
        `${p.red("error")}: no usable clipboard (xclip, wl-copy, pbcopy). Use --reveal.\n`
      );
      return 1;
    }
    session.io.out(
      `${p.green("✓")} ${entryLabel(match.entry)} copied to the clipboard (${result.bin}).\n`
    );
    return 0;
  } catch (error) {
    return reportError(session.io, session.colors, error);
  }
}

export interface AddOptions extends CommandOptions {
  kind: string;
  fields?: Record<string, string>;
  offline?: boolean;
  /**
   * Interactive session mode: a Ctrl-C at a form prompt means "leave the
   * session", so the cancellation is re-thrown instead of becoming a failed
   * `add` (exit 1). Single-shot `vaultkeepr add` keeps its current behaviour.
   */
  propagateCancel?: boolean;
}

/**
 * `vaultkeepr add --kind <kind>`: interactive form for the human. Secret
 * fields are only ever read from the prompt, never from argv.
 */
export async function runAdd(options: AddOptions): Promise<number> {
  if (!isEntryKind(options.kind)) {
    (options.io ?? defaultIO).err(`error: --kind expects ${ENTRY_KINDS.join("|")}\n`);
    return 2;
  }
  const kind = options.kind;
  if (kind === "passkey") {
    (options.io ?? defaultIO).err(
      "error: passkeys are created from the phone or the extension\n"
    );
    return 2;
  }
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const p = palette(session.colors);
  const prompter =
    options.prompter ??
    (interactiveTTY()
      ? clackPrompter()
      : plainPrompter(session.io, options.askFn ?? ask));
  try {
    const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
    printNotice(session, notice);

    const values: Record<string, string> = { ...(options.fields ?? {}) };
    const missing = FORM_FIELDS[kind].filter((field) => values[field.key] === undefined);
    if (prompter.interactive && missing.length > 0) {
      prompter.intro(`New ${KIND_LABELS[kind].toLowerCase()} entry`);
    }
    for (const field of missing) {
      const message = field.optional ? `${field.label} (optional)` : field.label;
      const answer = field.secret
        ? await prompter.secret({ message })
        : await prompter.text({ message });
      if (answer !== "") values[field.key] = answer;
    }

    const entry = buildEntry(kind, values, session.now());
    const vault: Vault = { ...snapshot.vault, entries: [...snapshot.vault.entries, entry] };
    await saveLocalVault(session.paths.vaultPath, session.identity, { vault, base: snapshot.base }, session.now());
    const published = options.offline
      ? { ok: false, error: "offline mode" }
      : await publishBestEffort(session, vault);
    session.io.out(
      `${p.green("✓")} ${entryLabel(entry)} added (${KIND_LABELS[kind]}, ${entry.id.slice(0, 8)})\n`
    );
    if (published.ok) {
      session.io.out(`${p.dim(`Published to IPFS: ${redactCid(published.cid)}`)}\n`);
    } else {
      session.io.err(
        `${p.yellow("!")} saved locally, publish deferred (${published.error}).\n`
      );
    }
    if (prompter.interactive) prompter.outro("Done.");
    return 0;
  } catch (error) {
    if (error instanceof PromptCancelledError) {
      if (options.propagateCancel) throw error;
      session.io.err(`${p.red("error")}: cancelled\n`);
      return 1;
    }
    return reportError(session.io, session.colors, error);
  }
}

export interface EditOptions extends CommandOptions {
  query: string;
  /** Flags that skip the corresponding prompt (non-secret fields only). */
  fields?: Record<string, string>;
  offline?: boolean;
}

/**
 * `vaultkeepr edit <entry>`: same per-kind form as `add`, pre-filled from the
 * current entry. Enter keeps the current value; a lone `-` clears an optional
 * field. Secret values are never echoed, only "kept" is shown.
 * Sync-published like `add`.
 */
export async function runEdit(options: EditOptions): Promise<number> {
  if (typeof options.query !== "string" || options.query.trim() === "") {
    (options.io ?? defaultIO).err("error: edit expects the name or ID of an entry\n");
    return 2;
  }
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const p = palette(session.colors);
  try {
    const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
    printNotice(session, notice);
    const match = findEntry(snapshot.vault.entries, options.query);
    if (match.kind === "passkey") {
      session.io.err(
        "error: passkeys are edited from the phone, not from a terminal\n"
      );
      return 2;
    }

    const current = formValuesFromEntry(match.entry);
    const values: Record<string, string> = { ...current, ...(options.fields ?? {}) };
    const askFn =
      options.askFn ?? ((question: string, askOptions?: AskOptions) => ask(question, askOptions));

    session.io.out(
      `${p.bold(`Edit ${KIND_LABELS[match.kind]} · ${entryLabel(match.entry)}`)} ${p.dim(
        `(${match.entry.id.slice(0, 8)})`
      )}\n`
    );
    for (const field of FORM_FIELDS[match.kind]) {
      if (options.fields !== undefined && options.fields[field.key] !== undefined) continue;
      const hint = formHintForField(field, current);
      const clearHint = field.optional && (current[field.key] ?? "") !== "" ? p.dim(" [-] to clear") : "";
      const suffix = hint !== "" ? p.dim(` [${hint}]`) : field.optional ? p.dim(" (optional)") : "";
      const answer = await askFn(`${field.label}${suffix}${clearHint} : `, {
        secret: field.secret
      });
      if (answer === "-" && field.optional) {
        values[field.key] = "";
      } else if (answer !== "") {
        values[field.key] = answer;
      }
    }

    const updated = updateEntryFromValues(match.entry, values, session.now());
    const vault: Vault = {
      ...snapshot.vault,
      entries: snapshot.vault.entries.map((entry) =>
        entry.id === updated.id ? updated : entry
      )
    };
    await saveLocalVault(
      session.paths.vaultPath,
      session.identity,
      { vault, base: snapshot.base },
      session.now()
    );
    const published = options.offline
      ? { ok: false, error: "offline mode" }
      : await publishBestEffort(session, vault);
    session.io.out(
      `${p.green("✓")} ${entryLabel(updated)} updated (${KIND_LABELS[match.kind]}, ${updated.id.slice(0, 8)})\n`
    );
    if (published.ok) {
      session.io.out(`${p.dim(`Published to IPFS: ${redactCid(published.cid)}`)}\n`);
    } else {
      session.io.err(
        `${p.yellow("!")} saved locally, publication deferred (${published.error}).\n`
      );
    }
    return 0;
  } catch (error) {
    return reportError(session.io, session.colors, error);
  }
}

export interface DeleteOptions extends CommandOptions {
  query: string;
  offline?: boolean;
  /** Skips the confirmation prompt (prompt-free scripted use). */
  yes?: boolean;
  confirmFn?: (question: string) => Promise<string>;
}

/**
 * `vaultkeepr delete <entry>`: confirmation shows label, kind and id only —
 * never the value — then removes the entry and publishes a tombstone so the
 * deletion propagates on the next merge instead of resurrecting the entry.
 */
export async function runDelete(options: DeleteOptions): Promise<number> {
  if (typeof options.query !== "string" || options.query.trim() === "") {
    (options.io ?? defaultIO).err("error: delete expects the name or ID of an entry\n");
    return 2;
  }
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const p = palette(session.colors);
  try {
    const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
    printNotice(session, notice);
    const match = findEntry(snapshot.vault.entries, options.query);

    session.io.out(`${p.bold("Delete this entry?")}\n`);
    session.io.out(`  ${p.dim("Label")}  ${entryLabel(match.entry)}\n`);
    session.io.out(`  ${p.dim("Type")}     ${KIND_LABELS[match.kind]}\n`);
    session.io.out(`  ${p.dim("ID")}       ${match.entry.id.slice(0, 8)}\n`);

    if (!options.yes) {
      const confirmFn =
        options.confirmFn ?? ((question: string) => ask(question));
      const answer = (await confirmFn("Confirm deletion? [y/N]: ")).trim().toLowerCase();
      if (answer !== "o" && answer !== "oui" && answer !== "y" && answer !== "yes") {
        session.io.out(`${p.dim("Cancelled.")}\n`);
        return 0;
      }
    }

    const vault = deleteVaultEntry(snapshot.vault, match.entry.id, session.now());
    await saveLocalVault(
      session.paths.vaultPath,
      session.identity,
      { vault, base: snapshot.base },
      session.now()
    );
    const published = options.offline
      ? { ok: false, error: "offline mode" }
      : await publishBestEffort(session, vault);
    session.io.out(
      `${p.green("✓")} ${entryLabel(match.entry)} deleted (${KIND_LABELS[match.kind]}, ${match.entry.id.slice(0, 8)})\n`
    );
    if (published.ok) {
      session.io.out(`${p.dim(`Tombstone published to IPFS: ${redactCid(published.cid)}`)}\n`);
    } else {
      session.io.err(
        `${p.yellow("!")} deletion saved locally, publication deferred (${published.error}).\n`
      );
    }
    return 0;
  } catch (error) {
    return reportError(session.io, session.colors, error);
  }
}

export interface StatusOptions extends CommandOptions {
  json?: boolean;
  offline?: boolean;
}

export interface AgentMenuEntry {
  id: string;
  label: string;
  kind: EntryKind;
  url?: string;
}

/**
 * Lists the entries the interactive menu may offer to delegate. Read-only and
 * deliberately the same path as `agent mandate` (paired session + local vault +
 * `sortEntries`): a passkey can never be handed to an agent, so it is excluded
 * here exactly as the command refuses it.
 */
export async function listDelegatableEntries(
  options: CommandOptions & { offline?: boolean } = {}
): Promise<AgentMenuEntry[]> {
  const session = await openSession(options);
  const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
  if (notice) printNotice(session, notice);
  return sortEntries(snapshot.vault.entries)
    .filter((entry) => entryKind(entry) !== "passkey")
    .map((entry) => ({
      id: entry.id,
      label: entryLabel(entry),
      kind: entryKind(entry),
      ...(entry.url === undefined || entry.url === "" ? {} : { url: entry.url })
    }));
}

export interface AgentMandateOptions extends CommandOptions {
  /** Repeatable `--entry`, resolved like `get` (id, id prefix, label, url). */
  entries: string[];
  /** `--bin`: binary each requested entry may be handed to. */
  bin: string;
  ttlDays?: number;
  /** `--prefixes`: comma-separated URL prefixes applied to every entry. */
  prefixes?: string;
  /** Base of the pair API; defaults to the paired identity's API base. */
  apiBase?: string;
  offline?: boolean;
  /** Injected spawn for tests: receives the candidate binaries and argv. */
  spawn?: (candidates: string[], argv: string[], env?: NodeJS.ProcessEnv) => Promise<number | null>;
  /** Injected temp dir parent for tests. */
  tempRoot?: string;
}

function parsePrefixFlag(raw: string): string[] {
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  if (parts.length === 0) throw new Error("--prefixes expects at least one URL");
  for (const part of parts) {
    let url: URL;
    try {
      url = new URL(part);
    } catch {
      throw new Error(`--prefixes : URL invalide « ${part} »`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error(`--prefixes : seule une URL http(s) est acceptée (« ${part} »)`);
    }
  }
  return parts;
}

/**
 * `vaultkeepr agent mandate`: builds the requested mandate spec from the local
 * vault, then hands the QR/wait loop to `vaultkeepr-agent mandate` with the
 * request attached to the pair session. The phone stays the only signer: this
 * command never seals a mandate, it only asks for one.
 */
export async function runAgentMandate(options: AgentMandateOptions): Promise<number> {
  const io = options.io ?? defaultIO;
  if (options.entries.length === 0) {
    io.err("error: mandate expects at least one --entry <id|label>\n");
    return 2;
  }
  if (options.bin.trim() === "") {
    io.err("error: mandate expects --bin <allowed binary name>\n");
    return 2;
  }
  if (
    options.ttlDays !== undefined &&
    (!Number.isInteger(options.ttlDays) || options.ttlDays < 1 || options.ttlDays > 365)
  ) {
    io.err("error: --ttl-days expects an integer between 1 and 365\n");
    return 2;
  }
  let prefixes: string[] | undefined;
  try {
    prefixes = options.prefixes === undefined ? undefined : parsePrefixFlag(options.prefixes);
  } catch (error) {
    io.err(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }

  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(io, false, error);
  }
  const p = palette(session.colors);
  try {
    const { snapshot, notice } = await openVault(session, { offline: Boolean(options.offline) });
    printNotice(session, notice);

    const resolved: { entry: VaultEntry; kind: EntryKind }[] = [];
    for (const query of options.entries) {
      const match = findEntry(snapshot.vault.entries, query);
      if (match.kind === "passkey") {
        io.err("error: a passkey cannot be delegated to an agent\n");
        return 2;
      }
      if (resolved.some((item) => item.entry.id === match.entry.id)) {
        io.err(`error: entry requested twice: ${entryLabel(match.entry)}\n`);
        return 2;
      }
      // API keys are the usual delegation target (the phone lists only those
      // by default); a login/note/card is still allowed, but say so.
      if (match.kind !== "api") {
        io.err(
          `${p.yellow("!")} ${entryLabel(match.entry)} is a ${KIND_LABELS[match.kind].toLowerCase()} — API entries are the usual delegation target\n`
        );
      }
      resolved.push(match);
    }

    const request = buildAgentMandateRequest({
      ttlDays: options.ttlDays,
      entries: resolved.map(({ entry }) => ({
        entryId: entry.id,
        bin: options.bin,
        ...(prefixes === undefined
          ? { urlPrefixes: defaultMandateUrlPrefixes(entry.url) }
          : { urlPrefixes: prefixes })
      }))
    });

    if (prefixes !== undefined) {
      for (const { entry } of resolved) {
        if (!entryUrlMatchesPrefixes(entry.url, prefixes)) {
          io.err(
            `${p.yellow("!")} ${entryLabel(entry)}: its service URL is outside the requested domains, the mandate will refuse its calls\n`
          );
        }
      }
    }

    const apiBase = options.apiBase ?? session.identity.apiBase;
    io.out(`${p.bold("Mandate request")} · ${request.entries.length} entry(ies) · ${request.ttlDays} day(s) · ${options.bin}\n`);
    for (const { entry, kind } of resolved) {
      io.out(`  ${KIND_LABELS[kind]} · ${entryLabel(entry)} (${entry.id.slice(0, 8)})\n`);
    }
    io.out(
      `${p.dim("The phone remains the signer: the request pre-fills the emission screen, confirm it on the phone.")}\n`
    );

    const tempRoot = options.tempRoot ?? tmpdir();
    const dir = await mkdtemp(join(tempRoot, "vaultkeepr-mandate-"));
    try {
      const requestPath = join(dir, "request.json");
      await writeFile(requestPath, `${JSON.stringify(request)}\n`, { encoding: "utf8", mode: 0o600 });
      const argv = ["mandate", "--request-file", requestPath, "--api", apiBase];
      const spawn = options.spawn ?? spawnAgentBinary;
      const env = options.env ?? process.env;
      // Do not leak the human identity passphrase to the mandate-scoped agent.
      const childEnv = { ...env };
      delete childEnv[IDENTITY_PASSPHRASE_ENV];
      const code = await spawn(agentBinaryCandidates(env, "agent"), argv, childEnv);
      if (code === null) {
        io.err(
          "error: vaultkeepr-agent not found in the PATH (install the @vaultkeepr/agent-cli package)\n"
        );
        return 127;
      }
      return code;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  } catch (error) {
    return reportError(io, session.colors, error);
  }
}

export async function runStatus(options: StatusOptions = {}): Promise<number> {
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const p = palette(session.colors);
  try {
    const stored = (await loadLocalVault(session.paths.vaultPath, session.identity)) ?? {
      vault: emptyVault(session.now()),
      base: null,
      savedAt: 0
    };
    // `status` is the natural refresh point for the derived, non-secret
    // summary the agent CLI reads; it never changes the vault itself.
    if (stored.savedAt > 0) {
      try {
        await writeVaultSummary(dirname(session.paths.vaultPath), stored.vault, stored.savedAt);
      } catch {
        // derived file only: a failure never blocks the status report
      }
    }
    const state = await loadSyncState(session.paths.syncStatePath, session.identity.address);
    let remote: { cid: string | null; error?: string } = { cid: null };
    if (!options.offline) {
      try {
        remote = { cid: await session.transport.readPointerCid(session.identity.address) };
      } catch (error) {
        remote = { cid: null, error: error instanceof Error ? error.message : String(error) };
      }
    }
    const counts = new Map<EntryKind, number>();
    for (const entry of stored.vault.entries) {
      const kind = entryKind(entry);
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }

    if (options.json) {
      const payload = {
        version: VERSION,
        address: redactAddress(session.identity.address),
        authType: session.identity.authType,
        apiBase: session.identity.apiBase,
        pairedAt: session.identity.pairedAt,
        vault: {
          entries: stored.vault.entries.length,
          byKind: Object.fromEntries(counts),
          savedAt: stored.savedAt
        },
        sync: {
          ...state,
          address: redactAddress(state.address),
          vaultCid: redactCid(state.vaultCid)
        },
        remote: { cid: redactCid(remote.cid), error: remote.error ?? null }
      };
      session.io.out(`${JSON.stringify(payload, null, 2)}\n`);
      return 0;
    }

    session.io.out(`${renderMiniHeader({ version: VERSION, colors: session.colors })}\n`);
    session.io.out("\n");
    session.io.out(
      `  ${p.dim("Account")}     ${redactAddress(session.identity.address)} (${session.identity.authType})\n`
    );
    session.io.out(`  ${p.dim("Paired")}      ${formatDate(session.identity.pairedAt)}\n`);
    session.io.out(`  ${p.dim("API")}         ${session.identity.apiBase}\n`);
    session.io.out(
      `  ${p.dim("Vault")}       ${stored.vault.entries.length} ${stored.vault.entries.length === 1 ? "entry" : "entries"}\n`
    );
    const byKind = [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([kind, count]) => `${KIND_LABELS[kind]} ${count}`)
      .join(" · ");
    if (byKind !== "") session.io.out(`              ${p.dim(byKind)}\n`);
    session.io.out(`  ${p.dim("Sync")}        ${syncHeadline(state, session.now(), p, remote)}\n`);
    session.io.out(
      `  ${p.dim("Last CID")}    ${redactCid(state.vaultCid)} · remote ${remote.error ? p.red("unreadable") : redactCid(remote.cid)}\n`
    );
    if (state.lastError) session.io.out(`  ${p.dim("Last error")}  ${p.yellow(state.lastError)}\n`);
    return 0;
  } catch (error) {
    return reportError(session.io, session.colors, error);
  }
}

function syncHeadline(
  state: SyncState,
  now: number,
  p: ReturnType<typeof palette>,
  remote: { cid: string | null; error?: string }
): string {
  if (remote.error) return p.red(`offline (${remote.error})`);
  if (!state.lastResolveAt) return p.yellow("never synced");
  const resolve = formatWhen(state.lastResolveAt, now);
  const publish = formatWhen(state.lastPublishAt, now);
  return `${p.green("up to date")} (read ${resolve}, published ${publish})`;
}

export interface SyncOptions extends CommandOptions {
  intervalSeconds?: number;
  once?: boolean;
  maxIterations?: number;
}

export async function runSync(options: SyncOptions = {}): Promise<number> {
  let session: Session;
  try {
    session = await openSession(options);
  } catch (error) {
    return reportError(options.io ?? defaultIO, false, error);
  }
  const intervalMs = Math.max(1, options.intervalSeconds ?? 15) * 1000;
  const controller = new AbortController();
  const onSigint = () => {
    session.io.err("\nstopping sync…\n");
    controller.abort();
  };
  process.once("SIGINT", onSigint);
  const prompter =
    options.prompter ??
    (interactiveTTY()
      ? clackPrompter()
      : plainPrompter(session.io, options.askFn ?? ask));
  if (options.once) {
    const spin = prompter.spinner();
    if (prompter.interactive) spin.start("Syncing…");
    try {
      const result = await pullMerge(syncContext(session));
      const local = await loadLocalVault(session.paths.vaultPath, session.identity);
      const published = local ? await publishBestEffort(session, local.vault) : { ok: false };
      const line = `sync: ${result.status}${published.ok ? " + published" : ""}`;
      if (prompter.interactive) spin.stop(line);
      session.io.out(`${line}\n`);
      return 0;
    } catch (error) {
      if (prompter.interactive) {
        spin.error(`sync failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      return reportError(session.io, session.colors, error);
    } finally {
      process.removeListener("SIGINT", onSigint);
    }
  }
  try {
    return await runSyncLoop(syncContext(session), {
      intervalMs,
      signal: controller.signal,
      maxIterations: options.maxIterations,
      onEvent: (line) => session.io.out(`${line}\n`)
    });
  } catch (error) {
    return reportError(session.io, session.colors, error);
  } finally {
    process.removeListener("SIGINT", onSigint);
  }
}

const COMPLETION_COMMANDS = [
  "pair",
  "list",
  "get",
  "add",
  "edit",
  "delete",
  "status",
  "sync",
  "agent",
  "completions",
  "help"
];

/** Static completions: commands, kinds, entry titles from the local vault. */
export function completionScript(shell: "bash" | "zsh"): string {
  const kinds = ENTRY_KINDS.join(" ");
  if (shell === "zsh") {
    return `#compdef vaultkeepr
_vaultkeepr() {
  local -a commands kinds agentCommands
  commands=(${COMPLETION_COMMANDS.map((command) => `'${command}'`).join(" ")})
  kinds=(${ENTRY_KINDS.map((kind) => `'${kind}'`).join(" ")})
  agentCommands=('init' 'list' 'run' 'http' 'mandate')
  _arguments -C \\
    '1:command:->commands' \\
    '*::argument:->args'
  case $state in
    commands) _describe 'command' commands ;;
    args)
      case $words[2] in
        add|list) _describe 'kind' kinds ;;
        edit|delete|get) _files -/ ;;
        agent) _describe 'sous-commande' agentCommands ;;
      esac
      ;;
  esac
}
_vaultkeepr "$@"
`;
  }
  return `# bash completion for vaultkeepr
_vaultkeepr() {
  local cur prev
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  case "$prev" in
    vaultkeepr) COMPREPLY=( $(compgen -W "${COMPLETION_COMMANDS.join(" ")}" -- "$cur") ) ;;
    --kind) COMPREPLY=( $(compgen -W "${kinds}" -- "$cur") ) ;;
    add|list) COMPREPLY=( $(compgen -W "${kinds}" -- "$cur") ) ;;
    agent) COMPREPLY=( $(compgen -W "init list run http mandate" -- "$cur") ) ;;
  esac
  return 0
}
complete -F _vaultkeepr vaultkeepr
`;
}

export interface CompletionsOptions extends CommandOptions {
  shell: string;
}

export async function runCompletions(options: CompletionsOptions): Promise<number> {
  const io = options.io ?? defaultIO;
  if (options.shell !== "bash" && options.shell !== "zsh") {
    io.err("error: completions expects bash or zsh\n");
    return 2;
  }
  io.out(completionScript(options.shell));
  return 0;
}