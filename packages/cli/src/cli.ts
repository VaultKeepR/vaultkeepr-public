import {
  runAdd,
  runAgentMandate,
  runCompletions,
  runDelete,
  runEdit,
  runGet,
  runList,
  runStatus,
  runSync,
  listDelegatableEntries,
  type AgentMenuEntry
} from "./commands";
import { runAgentDispatch } from "./agent";
import { runPair } from "./pairing";
import { ENTRY_KINDS, isEntryKind, KIND_LABELS } from "./entries";
import { detectLocale } from "./i18n";
import type { IdentityStoreOptions } from "./identity";
import { VERSION } from "./version";
import { renderBanner } from "./banner";
import { clackPrompter, interactiveTTY, PromptCancelledError, type Prompter } from "./prompts";
import { colorEnabled, defaultIO, palette, type CliIO } from "./ui";
import {
  AGENT_MANDATE_PRESETS,
  AGENT_MANDATE_REQUEST_DEFAULT_TTL_DAYS,
  AGENT_MANDATE_REQUEST_MAX_TTL_DAYS,
  entryUrlOrigin
} from "@vaultkeepr/core";

export const USAGE = `vaultkeepr — VaultKeepR vault client for the terminal (human)

Usage:
  vaultkeepr pair [--api <url>]
      Prints a pairing QR: VaultKeepR → Settings → Pair a terminal.
      The phone sends the vault sealed for this session; no master password is
      typed here. Identity and vault live in ~/.config/vaultkeepr/ (700/600);
      the identity secrets are protected by the OS keychain, or by the
      encrypted passphrase fallback described below.

  vaultkeepr list [--kind <${ENTRY_KINDS.join("|")}>] [--json] [--offline]
      Table of entries (type, label, username/URL, ID). Never a value.

  vaultkeepr get <entry> [--reveal] [--json] [--offline] [--write <path>]
      Copies the value to the clipboard (wl-copy, xclip, xsel, pbcopy).
      --reveal prints it, --json prints the whole entry.
      --write <path> writes ONLY the value to <path> (mode 600, no newline
      added) and prints a confirmation without the value.
      <entry>: ID (even partial), label, username or URL.

  Safe ways to use a secret (never display it):
    1. Clipboard, zero display:
         vaultkeepr get <ID>
    2. Secret to a file (mode 600), then use it:
         vaultkeepr get <ID> --write ~/.npmrc-line
         printf '//registry.npmjs.org/:_authToken=%s\\n' "$(cat ~/.npmrc-line)" >> ~/.npmrc
    3. Pipe into a tool that consumes stdin:
         vaultkeepr get <ID> --reveal | some-tool --token-stdin
       WARNING: never pipe --reveal to a terminal (echo, cat, less): the
       value would be displayed. Only into tools/files that read stdin.
       Pitfall: "npm config set <key> -" does NOT read stdin (it writes the
       literal "-"); use --write for config-file secrets.

  vaultkeepr add [--kind <kind>] [--title <t>] [--url <u>] [--username <u>] [--note <n>]
      Interactive form for the chosen type (arrow-key prompts on a terminal,
      plain prompts when piped). The secret value is always typed at the
      prompt, never passed as an argument. Kind "api" = label, value, optional
      service URL, optional note — no username/password pair.

  vaultkeepr edit <entry> [--title <t>] [--url <u>] [--username <u>] [--note <n>]
      Same form as add, pre-filled from the entry: Enter keeps the current
      value, "-" clears an optional field. No secret value is displayed
      (a "kept" mention is shown). Published like add.

  vaultkeepr delete <entry> [--yes]
      Confirmation (label, type, ID — never the value), then deletion and
      published tombstone: the deletion propagates on the next merge.

  vaultkeepr agent init|list|run|http|mandate [...]
      Single entry point for the agent family (delegates to vaultkeepr-agent
      and vaultkeepr-agent-http). See "vaultkeepr agent --help", notably
      "agent mandate": the mandate request carried by the QR, which the phone
      pre-fills and signs (the terminal never seals a mandate).

  vaultkeepr status [--json] [--offline]
      Paired account, sync state (read, publish, remote pointer), vault
      statistics, version.

  vaultkeepr sync [--interval <s>] [--once]
      Continuous sync: read the pointer, merge, publish local changes.
      Default interval 15 s. Ctrl-C to stop.

  vaultkeepr completions <bash|zsh>
      Completion script to source.

Identity protection:
  The master password and account secret key are never written in clear.
  They are kept in the OS keychain (macOS Keychain, Windows Credential
  Manager, Linux Secret Service). Without an OS keychain, identity.json holds
  only an Argon2id + XChaCha20-Poly1305 encrypted blob unlocked by an identity
  passphrase: prompted at a terminal, or supplied non-interactively with
  VK_IDENTITY_PASSPHRASE. VK_IDENTITY_STORAGE=passphrase forces that mode;
  VK_IDENTITY_STORAGE=os-keychain requires the OS store. Existing clear
  identity.json files migrate on first load (clear values removed, vault kept);
  if no keychain or passphrase is available the command fails explicitly.
  There is never a clear-text fallback.

Options:
  --api <url>      API base (default: https://app.vaultkeepr.xyz).
  --kind <kind>    ${ENTRY_KINDS.join(", ")}.
  --offline        No network call: work on the local vault.
  --json           JSON output (list, get, status). Never coloured, never branded.
  --reveal         Print the value instead of copying it (get).
  --write <path>   Write the value to <path> (mode 600), never printing it (get).
  --yes            Delete without asking for confirmation (delete).
  --interval <s>   Sync loop interval.
  --once           A single sync pass.
  -h, --help       This help.
  -v, --version    Version.

Exit: 0 success, 1 runtime error (network, vault, clipboard), 2 usage.

Bare vaultkeepr on a terminal opens the interactive session: the menu
returns after each action, agent mandate entries included; Quit or Ctrl-C
leaves. A command given as an argument, a piped stdin or --json stays
single-shot.
`;

export const MENU_ACTIONS = [
  { value: "list", label: "List entries", hint: "type, label, ID — never a value" },
  { value: "get", label: "Copy a value", hint: "choose an entry, copies to the clipboard" },
  { value: "add", label: "Add an entry", hint: "interactive form per type" },
  { value: "status", label: "Status", hint: "account, vault, sync state" },
  { value: "sync", label: "Sync once", hint: "read the pointer, merge, publish" },
  { value: "pair", label: "Pair this terminal", hint: "scan a QR from the phone" },
  {
    value: "agent-mandate",
    label: "Mandate an agent",
    hint: "QR carries the request, the phone signs"
  },
  { value: "agent-list", label: "Agent mandates", hint: "entries, commands, domains, expiry" },
  { value: "quit", label: "Quit", hint: "leave without changing anything" }
] as const;

export type MenuAction = (typeof MENU_ACTIONS)[number]["value"];

/** The default `--bin` of the interactive mandate flow: the HTTP broker. */
const MENU_DEFAULT_MANDATE_BIN = "vaultkeepr-agent-http";

export interface CommandMenuOptions {
  /** Injected prompt surface (tests). */
  prompter?: Prompter;
  /** Injected output (tests). */
  io?: CliIO;
  /**
   * Injected action runner (tests). Defaults to the real one, which calls the
   * same command functions as the CLI flags: the menu is a shell, not a second
   * implementation.
   */
  runAction?: (action: MenuAction, prompter: Prompter) => Promise<number>;
  /** Identity storage overrides (tests, non-TTY automation). */
  identity?: IdentityStoreOptions;
}

/**
 * One row per selected entry that carries a usable service URL, plus the
 * de-duplicated origin list the mandate request uses as its default. The rows
 * are what the form SHOWS: a computed default the user cannot see is a default
 * the user silently overrides (typed `api.openrouter.ai` over `openrouter.ai`).
 */
function computedPrefixDefaults(entries: AgentMenuEntry[]): {
  rows: { label: string; origin: string }[];
  origins: string[];
  list: string;
} {
  const rows: { label: string; origin: string }[] = [];
  const origins: string[] = [];
  for (const entry of entries) {
    const origin = entryUrlOrigin(entry.url);
    if (origin === null) continue;
    rows.push({ label: entry.label, origin });
    if (!origins.includes(origin)) origins.push(origin);
  }
  return { rows, origins, list: origins.join(",") };
}

/** Sentinel choices of the entry multiselect: never real entry ids. */
export const TOGGLE_ALL_ENTRIES = "__show_all_entries__";
export const TOGGLE_API_ENTRIES = "__show_api_entries__";
/** Sentinel of the binary select: the free-text escape for power users. */
export const OTHER_BINARY = "__other_binary__";
/** Sentinel of the prefixes select: free text is only reachable from here. */
export const CUSTOM_PREFIXES = "__custom_prefixes__";
/** Prefix of the "use the preset suggestion" select value; carries the domains. */
export const PRESET_PREFIXES_PREFIX = "__preset_prefixes__:";

/** Lifetimes offered by the mandate form; the API accepts up to 365 days. */
const MANDATE_TTL_CHOICES = [30, 90, 365] as const;

export interface MandateForm {
  /** Ids of the delegated entries. */
  entries: string[];
  bin: string;
  ttlDays: number;
  prefixes?: string;
}

/**
 * Resolves the request's URL prefixes, making the computed defaults impossible
 * to miss — a hidden placeholder was overridden by hand-typed, wrong URLs:
 *
 * - ONE distinct service URL → a SELECT with that URL preselected, the preset
 *   domains as an explicit alternative row, and free text ONLY behind
 *   "Type custom prefixes…";
 * - SEVERAL distinct service URLs → the per-entry list printed ABOVE the
 *   prompt (`  label → origin`), kept as placeholder + default; empty Enter
 *   accepts every shown default;
 * - no entry carries a URL → plain free text, no default.
 *
 * A typed list that differs from a computed default is never applied silently:
 * it goes through a y/N confirmation whose default answer is N (keep the
 * computed default). `null` means cancelled at one of the prompts.
 */
async function readPrefixes(
  io: CliIO,
  prompter: Prompter,
  selected: AgentMenuEntry[],
  presetDomains: string[]
): Promise<{ prefixes?: string } | null> {
  const defaults = computedPrefixDefaults(selected);
  const presetList = presetDomains.join(",");
  const accepted = (prefixes: string | undefined): { prefixes?: string } =>
    prefixes === undefined || prefixes === "" ? {} : { prefixes };

  /**
   * Applies a typed list: identical to the shown default (or empty, meaning
   * "the default") it goes through untouched; different, it needs a yes.
   *
   * `perEntry` is the multi-entry case: the CLI applies ONE prefix list to
   * EVERY delegated entry, so handing it the union shown above the prompt would
   * widen each entry's allow-list (the Stripe key could reach openrouter.ai).
   * There, accepting the defaults means "no explicit list": the agent request
   * then falls back to each entry's own service URL — exactly the shown rows.
   */
  const applyTyped = async (
    typed: string,
    shown: string,
    what: string,
    perEntry = false
  ): Promise<{ prefixes?: string }> => {
    const useShown = (): { prefixes?: string } => (perEntry ? {} : accepted(shown));
    if (typed === "" || shown === "" || typed === shown) {
      return typed === "" || typed === shown ? useShown() : accepted(typed);
    }
    const ok = await prompter.confirm({
      message: `Overriding ${what} (${shown}) with ${typed} — OK?`,
      initialValue: false
    });
    if (ok) return { prefixes: typed };
    io.out(`Keeping ${what}: ${shown}\n`);
    return useShown();
  };

  if (defaults.origins.length === 1) {
    const serviceUrl = defaults.origins[0]!;
    const scope =
      selected.length === 1
        ? "this entry's service URL"
        : `service URL of these ${defaults.rows.length} entries`;
    const pick = await prompter.select<string>({
      message: "Allowed URL prefixes",
      choices: [
        { value: serviceUrl, label: `${serviceUrl}  (${scope})`, hint: "default" },
        ...(presetList === ""
          ? []
          : [
              {
                value: `${PRESET_PREFIXES_PREFIX}${presetList}`,
                label: `Use the preset suggestion: ${presetList}`
              }
            ]),
        { value: CUSTOM_PREFIXES, label: "Type custom prefixes…", hint: "comma-separated URLs" }
      ],
      initialValue: serviceUrl
    });
    if (pick === null) return null;
    if (pick === CUSTOM_PREFIXES) {
      const typed = (
        await prompter.text({
          message: `URL prefixes (comma-separated, empty = ${serviceUrl})`,
          placeholder: serviceUrl,
          defaultValue: serviceUrl
        })
      ).trim();
      return await applyTyped(typed, serviceUrl, scope);
    }
    if (pick.startsWith(PRESET_PREFIXES_PREFIX)) {
      return { prefixes: pick.slice(PRESET_PREFIXES_PREFIX.length) };
    }
    // The preselected row is the computed default itself: leave the request
    // prefix-free so EVERY entry keeps its own service URL (identical to the
    // previous empty-answer behaviour, never a widened union).
    return {};
  }

  if (defaults.origins.length > 1) {
    io.out("URL prefixes default to each entry's service URL:\n");
    for (const row of defaults.rows) io.out(`  ${row.label} → ${row.origin}\n`);
    io.out("\n");
  }
  const fallback = defaults.list === "" ? "each entry service URL" : defaults.list;
  const typed = (
    await prompter.text({
      message: `Allowed URL prefixes (comma-separated, empty = ${
        defaults.origins.length > 1 ? `each entry's own service URL: ${fallback}` : fallback
      }${presetList === "" ? "" : `; preset suggestion: ${presetList}`})`,
      // Placeholder only: @clack/prompts RENDERS it on a plain TTY, and an
      // empty Enter must leave the request prefix-free so each entry keeps its
      // own service URL. A defaultValue here would send the union to every
      // entry (see `applyTyped`).
      ...(defaults.list === "" ? {} : { placeholder: defaults.list })
    })
  ).trim();
  return await applyTyped(
    typed,
    defaults.list,
    defaults.origins.length > 1 ? "the service URLs" : "the service URL",
    defaults.origins.length > 1
  );
}

/**
 * The prompts of the interactive mandate form, in order. `null` means the user
 * cancelled at one of them (Esc/Ctrl-C): the caller prints "Nothing done." and
 * the session loop shows the menu again, it never exits.
 *
 * API keys are listed first and are the only category shown by default — the
 * same rule as the phone's emission screen; the last row of the multiselect
 * reloads the list with every non-passkey entry.
 *
 * The binary is a CHOICE (the preset's bundled binaries) with a free-text
 * escape, and the lifetime is a choice too (30/90/365): a free-text field
 * whose default value @clack/prompts does not render looked like an empty,
 * stuck prompt.
 */
async function readMandateForm(
  io: CliIO,
  prompter: Prompter,
  ordered: AgentMenuEntry[]
): Promise<MandateForm | null> {
  const apiOnly = ordered.filter((entry) => entry.kind === "api");
  try {
    let showAll = apiOnly.length === 0;
    let picked: string[] = [];
    let selected: AgentMenuEntry[] | null = null;
    while (selected === null) {
      const pool = showAll ? ordered : apiOnly;
      const visible = picked.filter((id) => pool.some((entry) => entry.id === id));
      const result = await prompter.multiselect<string>({
        message: "Entries to delegate",
        choices: [
          ...pool.map((entry) => ({
            value: entry.id,
            label: `${entry.label} (${KIND_LABELS[entry.kind]})`,
            hint: entry.url ?? entry.id.slice(0, 8)
          })),
          showAll
            ? {
                value: TOGGLE_API_ENTRIES,
                label: "Show API entries only",
                hint: "API keys are the usual delegation target"
              }
            : {
                value: TOGGLE_ALL_ENTRIES,
                label: "Show all entry types",
                hint: "logins, notes, cards…"
              }
        ],
        initialValues: visible
      });
      if (result === null) return null;
      picked = result.filter(
        (value) => value !== TOGGLE_ALL_ENTRIES && value !== TOGGLE_API_ENTRIES
      );
      if (result.includes(showAll ? TOGGLE_API_ENTRIES : TOGGLE_ALL_ENTRIES)) {
        showAll = !showAll;
        continue;
      }
      if (picked.length === 0) return null;
      selected = ordered.filter((entry) => picked.includes(entry.id));
    }

    const presetId = await prompter.select<string>({
      message: "Preset (pre-fills the binary)",
      choices: [
        ...AGENT_MANDATE_PRESETS.map((preset) => ({ value: preset.id, label: preset.label })),
        { value: "manual", label: "Manual", hint: "type the binary and the domains" }
      ]
    });
    if (presetId === null) return null;
    const preset = AGENT_MANDATE_PRESETS.find((candidate) => candidate.id === presetId);
    const defaultBin = preset?.commands[0]?.bin ?? MENU_DEFAULT_MANDATE_BIN;
    const presetBins = [...new Set((preset?.commands ?? []).map((command) => command.bin))];
    const binChoices = [...(presetBins.length === 0 ? [defaultBin] : presetBins)];
    const binPick = await prompter.select<string>({
      message: "Allowed binary",
      choices: [
        ...binChoices.map((bin) => ({
          value: bin,
          label: bin,
          ...(bin === MENU_DEFAULT_MANDATE_BIN ? { hint: "HTTP broker" } : {})
        })),
        { value: OTHER_BINARY, label: "Type another binary…" }
      ],
      initialValue: defaultBin
    });
    if (binPick === null) return null;
    let bin = binPick;
    if (binPick === OTHER_BINARY) {
      const answer = await prompter.text({
        message: `Binary name (default: ${defaultBin})`,
        defaultValue: defaultBin
      });
      bin = answer.trim() === "" ? defaultBin : answer.trim();
    }

    // The preset never injects its own domains as the default: they belong to
    // the preset's product, not necessarily to the delegated entry (the phone
    // auto-corrects too). The entry service URLs stay the default; the preset
    // domains are offered as an explicit alternative choice.
    const presetDomains = [
      ...new Set((preset?.commands ?? []).flatMap((command) => command.allowedUrlPrefixes ?? []))
    ];
    const prefixAnswer = await readPrefixes(io, prompter, selected, presetDomains);
    if (prefixAnswer === null) return null;
    const prefixes = prefixAnswer.prefixes;

    const ttlPick = await prompter.select<string>({
      message: "Lifetime in days",
      choices: MANDATE_TTL_CHOICES.map((days) => ({
        value: String(days),
        label: `${days} days`
      })),
      initialValue: String(AGENT_MANDATE_REQUEST_DEFAULT_TTL_DAYS)
    });
    if (ttlPick === null) return null;
    const ttlDays = Number.parseInt(ttlPick, 10);
    if (!Number.isInteger(ttlDays) || ttlDays < 1 || ttlDays > AGENT_MANDATE_REQUEST_MAX_TTL_DAYS) {
      throw new Error(
        `lifetime expects an integer between 1 and ${AGENT_MANDATE_REQUEST_MAX_TTL_DAYS} days`
      );
    }

    return {
      entries: selected.map((entry) => entry.id),
      bin,
      ttlDays,
      ...(prefixes === undefined ? {} : { prefixes })
    };
  } catch (error) {
    // Cancel at ANY prompt of the form: nothing was requested, back to the menu.
    if (error instanceof PromptCancelledError) return null;
    throw error;
  }
}

/**
 * Interactive `agent mandate`: pick the entries, confirm binary / domains /
 * lifetime, then hand over to {@link runAgentMandate} — which prints the QR
 * that carries the REQUEST and waits for the phone. The terminal never seals a
 * mandate and never displays a value.
 */
async function menuMandate(
  env: NodeJS.ProcessEnv,
  io: CliIO,
  prompter: Prompter,
  identity?: IdentityStoreOptions
): Promise<number> {
  const configDir = env.VK_CONFIG_DIR?.trim() || undefined;
  let entries: AgentMenuEntry[];
  try {
    entries = await listDelegatableEntries({ configDir, io, env, identity });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.err(`${palette(colorEnabled()).red("error")}: ${message}\n`);
    return 1;
  }
  if (entries.length === 0) {
    io.out("No entry can be delegated: the vault has no delegatable entry.\n");
    return 0;
  }
  // API keys first: they are what the agent presets are written for.
  const ordered = [...entries].sort((left, right) => {
    if (left.kind === right.kind) return left.label.localeCompare(right.label);
    return left.kind === "api" ? -1 : right.kind === "api" ? 1 : 0;
  });
  const form = await readMandateForm(io, prompter, ordered);
  if (form === null) {
    io.out("Nothing done.\n");
    return 0;
  }

  const code = await runAgentMandate({
    entries: form.entries,
    bin: form.bin,
    ttlDays: form.ttlDays,
    ...(form.prefixes === undefined ? {} : { prefixes: form.prefixes }),
    configDir,
    env,
    io,
    identity
  });
  return reportAgentExit(io, code, "vaultkeepr-agent mandate");
}

/**
 * Reports a non-zero exit of a delegated agent binary, then returns the code so
 * the menu can show the session again. The binary's own error is on stderr
 * already (stdio inherited); this line says which agent command failed.
 */
function reportAgentExit(io: CliIO, code: number, label: string): number {
  if (code !== 0) {
    io.err(`${palette(colorEnabled()).red("error")}: ${label} exited with code ${code}\n`);
  }
  return code;
}

/**
 * Runs one menu entry. Every branch lands on the same code path as the
 * single-shot CLI: `get` asks for the entry first, the agent entries reuse
 * `runAgentMandate` / `runAgentDispatch`, everything else is `main([action])`.
 */
async function runMenuAction(
  action: MenuAction,
  env: NodeJS.ProcessEnv,
  io: CliIO,
  prompter: Prompter,
  identity?: IdentityStoreOptions
): Promise<number> {
  switch (action) {
    case "get": {
      const query = await prompter.text({ message: "Entry (ID, label, username or URL)" });
      if (query === "") {
        io.out("Nothing done.\n");
        return 0;
      }
      return await main(["get", query], env, { identity });
    }
    case "agent-mandate":
      return await menuMandate(env, io, prompter, identity);
    case "agent-list":
      return reportAgentExit(
        io,
        await runAgentDispatch({ argv: ["list"], io, env }),
        "vaultkeepr-agent list"
      );
    default:
      return await main([action], env, { interactiveSession: true, identity });
  }
}

/**
 * Bare `vaultkeepr` on a TTY: brand banner, then an arrow-key command menu that
 * keeps the session open — an action returns to the menu, only Quit (or
 * Ctrl-C at any prompt) leaves. The loop is TTY-only: a command, a piped stdin
 * or `--json` all stay single-shot.
 */
export async function commandMenu(
  env: NodeJS.ProcessEnv,
  options: CommandMenuOptions = {}
): Promise<number> {
  const colors = colorEnabled();
  const io = options.io ?? defaultIO;
  const prompter = options.prompter ?? clackPrompter();
  const runAction =
    options.runAction ??
    ((action: MenuAction, active: Prompter) =>
      runMenuAction(action, env, io, active, options.identity));
  io.out(renderBanner({ version: VERSION, colors, columns: process.stdout.columns }));
  io.out("\n");
  for (;;) {
    let action: MenuAction | null;
    try {
      action = await prompter.select<MenuAction>({
        message: "What do you want to do?",
        choices: MENU_ACTIONS.map((entry) => ({
          value: entry.value,
          label: entry.label,
          hint: entry.hint
        }))
      });
    } catch (error) {
      if (error instanceof PromptCancelledError) {
        prompter.outro("Cancelled.");
        return 0;
      }
      throw error;
    }
    if (action === null || action === "quit") {
      prompter.outro("Nothing done.");
      return 0;
    }
    try {
      await runAction(action, prompter);
    } catch (error) {
      // Ctrl-C inside an action's prompt: quit the session cleanly, no trace.
      if (error instanceof PromptCancelledError) {
        prompter.outro("Cancelled.");
        return 0;
      }
      // Anything else is a bug in a command: report it, keep the session open.
      const message = error instanceof Error ? error.message : String(error);
      io.err(`${palette(colors).red("error")}: ${message}\n`);
    }
    // Blank line: separates the action output from the next menu.
    io.out("\n");
  }
}

const FLAGS = new Set([
  "--json",
  "--reveal",
  "--offline",
  "--once",
  "--yes",
  "-h",
  "--help",
  "-v",
  "--version"
]);
const VALUED = new Set([
  "--api",
  "--kind",
  "--title",
  "--url",
  "--username",
  "--note",
  "--interval",
  "--write"
]);

interface ParsedArgs {
  positional: string[];
  flags: Set<string>;
  values: Map<string, string>;
  error?: string;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags = new Set<string>();
  const values = new Map<string, string>();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (FLAGS.has(arg)) {
      flags.add(arg);
      continue;
    }
    const [name, inlineValue] = arg.includes("=") ? arg.split(/=(.*)/s, 2) : [arg, undefined];
    if (VALUED.has(name)) {
      const value = inlineValue ?? argv[i + 1];
      if (typeof value !== "string" || value.startsWith("--")) {
        return { positional, flags, values, error: `${name} expects a value` };
      }
      values.set(name, value);
      if (inlineValue === undefined) i++;
      continue;
    }
    if (arg.startsWith("-")) {
      return { positional, flags, values, error: `unknown option: ${arg}` };
    }
    positional.push(arg);
  }
  return { positional, flags, values };
}

function parseIntervalSeconds(raw: string | undefined): number | null {
  if (raw === undefined) return 15;
  if (!/^[0-9]+$/.test(raw)) return null;
  const seconds = Number.parseInt(raw, 10);
  return seconds > 0 ? seconds : null;
}

/** `--title/--url/--username/--note` → form field values (add and edit). */
function fieldsFromFlags(values: Map<string, string>): Record<string, string> {
  const fields: Record<string, string> = {};
  const title = values.get("--title");
  const url = values.get("--url");
  const username = values.get("--username");
  const note = values.get("--note");
  if (title !== undefined) fields.title = title;
  if (url !== undefined) fields.url = url;
  if (username !== undefined) fields.username = username;
  if (note !== undefined) fields.notes = note;
  return fields;
}

const MANDATE_VALUED = new Set(["--bin", "--ttl-days", "--prefixes", "--api"]);
const MANDATE_FLAGS = new Set(["--offline"]);

interface ParsedMandateArgs {
  entries: string[];
  values: Map<string, string>;
  flags: Set<string>;
  help?: boolean;
  error?: string;
}

/**
 * `agent mandate` flags are the only agent flags this client interprets;
 * every other subcommand is handed to the agent binary verbatim so its own
 * contract (run's `--entry`, `--`) is never mangled here.
 */
function parseMandateArgs(argv: string[]): ParsedMandateArgs {
  const entries: string[] = [];
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") return { entries, values, flags, help: true };
    if (MANDATE_FLAGS.has(arg)) {
      flags.add(arg);
      continue;
    }
    const [name, inlineValue] = arg.includes("=") ? arg.split(/=(.*)/s, 2) : [arg, undefined];
    if (name === "--entry" || MANDATE_VALUED.has(name)) {
      const value = inlineValue ?? argv[i + 1];
      if (typeof value !== "string" || value === "" || value.startsWith("--")) {
        return { entries, values, flags, error: `${name} expects a value` };
      }
      if (name === "--entry") entries.push(value);
      else values.set(name, value);
      if (inlineValue === undefined) i++;
      continue;
    }
    return { entries, values, flags, error: `unknown option: ${arg}` };
  }
  return { entries, values, flags };
}

function parsePositiveInt(raw: string | undefined): number | undefined | null {
  if (raw === undefined) return undefined;
  if (!/^[0-9]+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return parsed > 0 ? parsed : null;
}

export interface MainOptions {
  /**
   * Called from the interactive menu session: prompts that are cancelled leave
   * the whole session instead of failing the single action.
   */
  interactiveSession?: boolean;
  /** Identity storage overrides (tests, non-TTY automation). */
  identity?: IdentityStoreOptions;
}

export async function main(
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
  options: MainOptions = {}
): Promise<number> {
  const command = argv[0];
  if (!command) {
    // Bare invocation: the brand banner and an arrow-key menu on a TTY, the
    // plain usage text when piped (scripts, CI, --json consumers never see it).
    if (interactiveTTY()) return await commandMenu(env);
    process.stdout.write(USAGE);
    return 1;
  }
  if (command === "-h" || command === "--help" || command === "help") {
    process.stdout.write(USAGE);
    return 0;
  }
  if (command === "-v" || command === "--version" || command === "version") {
    process.stdout.write(`vaultkeepr ${VERSION}\n`);
    return 0;
  }
  const configDir = env.VK_CONFIG_DIR?.trim() || undefined;

  // `agent` owns its own argument grammar: delegate verbatim, except `mandate`
  // which needs the vault to resolve entries.
  if (command === "agent") {
    const subcommand = argv[1];
    if (subcommand !== "mandate") {
      return await runAgentDispatch({ argv: argv.slice(1), io: defaultIO, env });
    }
    const parsedMandate = parseMandateArgs(argv.slice(2));
    if (parsedMandate.help) {
      const { agentUsage } = await import("./agent");
      process.stdout.write(agentUsage());
      return 0;
    }
    if (parsedMandate.error) {
      process.stderr.write(`error: ${parsedMandate.error}\n`);
      return 2;
    }
    const ttlDays = parsePositiveInt(parsedMandate.values.get("--ttl-days"));
    if (ttlDays === null) {
      process.stderr.write("error: --ttl-days expects a positive number of days\n");
      return 2;
    }
    return await runAgentMandate({
      entries: parsedMandate.entries,
      bin: parsedMandate.values.get("--bin") ?? "",
      ttlDays,
      prefixes: parsedMandate.values.get("--prefixes"),
      apiBase: parsedMandate.values.get("--api"),
      offline: parsedMandate.flags.has("--offline"),
      configDir,
      env,
      identity: options.identity
    });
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

  switch (command) {
    case "pair": {
      if (parsed.positional.length > 0) {
        process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
        return 2;
      }
      return await runPair({
        apiBase: parsed.values.get("--api"),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "list": {
      if (parsed.positional.length > 0) {
        process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
        return 2;
      }
      return await runList({
        kind: parsed.values.get("--kind"),
        json: parsed.flags.has("--json"),
        offline: parsed.flags.has("--offline"),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "get": {
      if (parsed.positional.length !== 1) {
        process.stderr.write("error: get expects an entry (name or ID)\n");
        return 2;
      }
      const writePath = parsed.values.get("--write");
      if (writePath !== undefined && (parsed.flags.has("--reveal") || parsed.flags.has("--json"))) {
        process.stderr.write("error: --write cannot be combined with --reveal or --json\n");
        return 2;
      }
      return await runGet({
        query: parsed.positional[0],
        reveal: parsed.flags.has("--reveal"),
        json: parsed.flags.has("--json"),
        offline: parsed.flags.has("--offline"),
        ...(writePath === undefined ? {} : { writePath }),
        locale: detectLocale(env),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "add": {
      if (parsed.positional.length > 0) {
        process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
        return 2;
      }
      const kind = parsed.values.get("--kind");
      if (!kind) {
        if (!interactiveTTY()) {
          process.stderr.write(`error: add expects --kind <${ENTRY_KINDS.join("|")}>\n`);
          return 2;
        }
        const chosen = await clackPrompter().select<string>({
          message: "Entry type",
          choices: ENTRY_KINDS.filter((candidate) => candidate !== "passkey").map((candidate) => ({
            value: candidate,
            label: KIND_LABELS[candidate]
          }))
        });
        if (chosen === null) {
          if (options.interactiveSession) throw new PromptCancelledError();
          process.stderr.write("error: cancelled\n");
          return 1;
        }
        if (!isEntryKind(chosen)) {
          process.stderr.write(`error: add expects --kind <${ENTRY_KINDS.join("|")}>\n`);
          return 2;
        }
        return await runAdd({
          kind: chosen,
          fields: fieldsFromFlags(parsed.values),
          offline: parsed.flags.has("--offline"),
          configDir,
          env,
          identity: options.identity,
          propagateCancel: options.interactiveSession === true
        });
      }
      return await runAdd({
        kind,
        fields: fieldsFromFlags(parsed.values),
        offline: parsed.flags.has("--offline"),
        configDir,
        env,
        identity: options.identity,
        propagateCancel: options.interactiveSession === true
      });
    }
    case "edit": {
      if (parsed.positional.length !== 1) {
        process.stderr.write("error: edit expects one entry (name or ID)\n");
        return 2;
      }
      return await runEdit({
        query: parsed.positional[0],
        fields: fieldsFromFlags(parsed.values),
        offline: parsed.flags.has("--offline"),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "delete": {
      if (parsed.positional.length !== 1) {
        process.stderr.write("error: delete expects one entry (name or ID)\n");
        return 2;
      }
      return await runDelete({
        query: parsed.positional[0],
        yes: parsed.flags.has("--yes"),
        offline: parsed.flags.has("--offline"),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "status": {
      if (parsed.positional.length > 0) {
        process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
        return 2;
      }
      return await runStatus({
        json: parsed.flags.has("--json"),
        offline: parsed.flags.has("--offline"),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "sync": {
      if (parsed.positional.length > 0) {
        process.stderr.write(`error: unexpected argument: ${parsed.positional[0]}\n`);
        return 2;
      }
      const intervalSeconds = parseIntervalSeconds(parsed.values.get("--interval"));
      if (intervalSeconds === null) {
        process.stderr.write("error: --interval expects a positive number of seconds\n");
        return 2;
      }
      return await runSync({
        intervalSeconds,
        once: parsed.flags.has("--once"),
        configDir,
        env,
        identity: options.identity
      });
    }
    case "completions": {
      if (parsed.positional.length !== 1) {
        process.stderr.write("error: completions expects bash or zsh\n");
        return 2;
      }
      return await runCompletions({ shell: parsed.positional[0] });
    }
    default:
      process.stderr.write(`error: unknown command: ${command}\n\n${USAGE}`);
      return 2;
  }
}