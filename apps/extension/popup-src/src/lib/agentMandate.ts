import {
  AGENT_MANDATE_MANUAL_PRESET_ID,
  DEFAULT_AGENT_MANDATE_TTL_MS,
  derivePairSecret,
  encryptForPair,
  entryUrlMatchesPrefixes,
  entryUrlOrigin,
  generatePairKeypair,
  getAgentMandatePreset,
  getEntryDisplayName,
  isInterpreterBin,
  issueAgentMandate,
  mergeUrlPrefixes,
  parseAgentMandateRequest,
  parsePairUri,
  parseUrlPrefixInput,
  presetCommandsForEntry,
  assertAllowedAgentBin,
  type AgentMandateAllowedCommand,
  type AgentMandateFile,
  type AgentMandateRequest,
  type PairKeypair,
  type VaultEntry as CoreVaultEntry
} from "@vaultkeepr/core";
import { isApiEntry, type ApiEntryLike } from "./apiKey";

/**
 * Agent mandate issuance from the Chrome extension.
 *
 * The extension is a second emitter of the exact same sealed format as the
 * phone: it reads its own vault, seals the selected entries for the CLI
 * public key and pushes the sealed file through the existing pair relay. It
 * never stores the mandate, so the plaintext scope lives only in memory for
 * the duration of the call.
 *
 * The crypto is NOT reimplemented here: every sealing primitive comes from
 * `@vaultkeepr/core` (`issueAgentMandate`, `encryptForPair`, …). This module is
 * the thin wrapper, ported from the mobile reference
 * `apps/ios/src/lib/agentMandate.ts`.
 *
 * The relay session is single use: `POST /api/pair/{id}` answers 404 once the
 * CLI has read the payload, so a rotation needs a fresh `vaultkeepr-agent
 * init` / `vaultkeepr agent mandate` URI.
 */

/** Same relay as the pair flow in `PairQrCode.tsx`. */
export const AGENT_MANDATE_API_BASE = "https://app.vaultkeepr.xyz";

/** The subset of `fetch` this flow needs; injectable so tests stay offline. */
export type PairFetchResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};

export type PairFetch = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<PairFetchResponse>;

/** What the extension learns about the agent: from the URI and from the relay. */
export interface AgentMandateSession {
  sessionId: string;
  /** CLI public key, read from the URI and checked against the relay session. */
  agentPublicKeyHex: string;
  /** CLI device name, reused as `agent` in the mandate payload. */
  agentDeviceName: string;
  /**
   * Optional mandate request sent by the terminal (option A). It only
   * pre-fills the emission screen: the user reviews and confirms, the
   * extension signs.
   */
  request?: AgentMandateRequest;
}

/** One selected vault entry plus the execution rule its agent may use. */
export interface AgentMandateSelection {
  entryId: string;
  /**
   * Chosen preset id, or {@link AGENT_MANDATE_MANUAL_PRESET_ID} for the
   * free-text path. A preset fills `bin`/`argvPrefix`/domain constraints; the
   * manual fields only count when this is the manual id.
   */
  preset: string;
  /** Binary the entry may be handed to. Empty means "not decided". */
  bin: string;
  /** Optional leading arguments, whitespace separated (`api v1`). */
  argvPrefix: string;
  /**
   * Raw allowed-domains field (whitespace or comma separated URL prefixes).
   * The screen prefills it from the entry's service URL; the user can edit or
   * clear it. Blank / absent means "no domain restriction".
   */
  urlPrefixes?: string;
}

export interface IssuedAgentMandate {
  file: AgentMandateFile;
  /** Issuance time, the snapshot timestamp the agent will report. */
  issuedAt: number;
  /** Real expiry shown to the user; equal to `issuedAt + ttlMs`. */
  expiresAt: number;
}

/** `" api  v1 "` -> `["api", "v1"]`; blank input -> no prefix at all. */
export function parseArgvPrefix(raw: string): string[] | undefined {
  const parts = raw.trim().split(/\s+/).filter((part) => part.length > 0);
  return parts.length > 0 ? parts : undefined;
}

/** A preset selection carries `preset` other than the manual escape. */
export function isPresetSelection(selection: { preset?: string }): boolean {
  const preset = selection.preset;
  return (
    preset !== undefined &&
    preset !== "" &&
    preset !== AGENT_MANDATE_MANUAL_PRESET_ID
  );
}

/**
 * The issue button stays disabled until at least one entry is selected and
 * every selected entry resolves to an allowed rule: a known preset, or a
 * non-empty manual binary that is not an interpreter.
 */
export function canIssueMandate(
  selections: { preset?: string; bin: string }[]
): boolean {
  return (
    selections.length > 0 && selections.every(isIssuableSelection)
  );
}

function isIssuableSelection(selection: {
  preset?: string;
  bin: string;
}): boolean {
  if (isPresetSelection(selection)) {
    return getAgentMandatePreset(selection.preset as string) !== undefined;
  }
  const bin = selection.bin.trim();
  return bin.length > 0 && !isInterpreterBin(bin);
}

/**
 * Builds `scope.allowedCommands`, the only execution rule the CLI enforces.
 * A preset expands to one rule per bundled binary (with its domain allowlist
 * for the HTTP broker); the manual path keeps the single free-text rule.
 *
 * The selection's allowed-domains field is merged into every rule that
 * already carries a domain allowlist (the HTTP broker rules), and becomes the
 * manual rule's own allowlist. Blank input keeps the previous behaviour: no
 * restriction at all.
 */
export function toAllowedCommands(
  selections: AgentMandateSelection[]
): AgentMandateAllowedCommand[] {
  const rules: AgentMandateAllowedCommand[] = [];
  for (const selection of selections) {
    const prefixes = parseUrlPrefixInput(selection.urlPrefixes);
    if (isPresetSelection(selection)) {
      const preset = presetCommandsForEntry(selection.preset, selection.entryId);
      if (preset === null) {
        throw new Error(`profil inconnu : ${selection.preset}`);
      }
      for (const rule of preset) {
        // Only rules that are already domain-scoped can receive the entry's
        // own domain: a non-HTTP preset keeps its unrestricted rule.
        if (rule.allowedUrlPrefixes === undefined || prefixes === undefined) {
          rules.push(rule);
          continue;
        }
        rules.push({
          ...rule,
          allowedUrlPrefixes: mergeUrlPrefixes(rule.allowedUrlPrefixes, prefixes)
        });
      }
      continue;
    }
    const argvPrefix = parseArgvPrefix(selection.argvPrefix);
    rules.push({
      entryId: selection.entryId,
      bin: selection.bin.trim(),
      ...(argvPrefix === undefined ? {} : { argvPrefix }),
      ...(prefixes === undefined ? {} : { allowedUrlPrefixes: prefixes })
    });
  }
  return rules;
}

/** Default value of the allowed-domains field for an entry: its service origin. */
export function defaultUrlPrefixesForEntry(entry: CoreVaultEntry): string {
  return entryUrlOrigin(entry.url) ?? "";
}

/** Emission-screen state rebuilt from a terminal mandate request. */
export interface MandatePrefixAdjustment {
  /** Entry whose requested domains did not match its own service URL. */
  entryId: string;
  /** The request's prefixes, offered back as a suggestion, never re-applied. */
  suggestedPrefixes: string[];
}

export interface MandateRequestPrefill {
  selections: Record<string, AgentMandateSelection>;
  /** Requested entries absent from this vault (ignored, warned). */
  missingEntryIds: string[];
  ttlDays: number;
  /**
   * Entries whose requested domains were replaced by their own service URL
   * because the two disagreed. The screen shows the replaced list as a
   * suggestion.
   */
  prefixAdjustments: MandatePrefixAdjustment[];
}

/**
 * Pre-fills the emission screen from the request carried by the URI (option
 * A). Pure so the mapping is testable: every requested entry that the
 * extension actually holds becomes a manual selection with the requested
 * binary and domains; the lifetime comes from the request. Unknown entries
 * are reported, never invented. No request means the manual flow, untouched.
 *
 * The request's domains never override an entry they do not cover: when the
 * terminal sent a preset's product domains for a different service, the
 * prefill uses the entry's own service URL and keeps the replaced list as a
 * visible suggestion.
 */
export function mandatePrefillFromRequest(
  request: AgentMandateRequest | undefined,
  vaultEntries: CoreVaultEntry[]
): MandateRequestPrefill | null {
  if (request === undefined) return null;
  const byId = new Map(vaultEntries.map((entry) => [entry.id, entry]));
  const selections: Record<string, AgentMandateSelection> = {};
  const missingEntryIds: string[] = [];
  const prefixAdjustments: MandatePrefixAdjustment[] = [];

  for (const requested of request.entries) {
    const entry = byId.get(requested.entryId);
    if (entry === undefined) {
      missingEntryIds.push(requested.entryId);
      continue;
    }
    const requestedPrefixes = requested.urlPrefixes ?? [];
    const ownOrigin = defaultUrlPrefixesForEntry(entry);
    let urlPrefixes: string;
    if (requestedPrefixes.length === 0) {
      urlPrefixes = ownOrigin;
    } else if (ownOrigin === "" || entryUrlMatchesPrefixes(entry.url, requestedPrefixes)) {
      urlPrefixes = requestedPrefixes.join(" ");
    } else {
      urlPrefixes = ownOrigin;
      prefixAdjustments.push({
        entryId: entry.id,
        suggestedPrefixes: [...requestedPrefixes]
      });
    }
    selections[entry.id] = {
      entryId: entry.id,
      preset: AGENT_MANDATE_MANUAL_PRESET_ID,
      bin: requested.bin,
      argvPrefix: (requested.argvPrefix ?? []).join(" "),
      urlPrefixes
    };
  }

  return { selections, missingEntryIds, ttlDays: request.ttlDays, prefixAdjustments };
}

/** Kind badge of a review row: API, login, or the entry's own category. */
export type MandateReviewKind = "api" | "login" | "other";

export function mandateReviewKind(entry: CoreVaultEntry): MandateReviewKind {
  if (isApiEntry(entry as ApiEntryLike)) return "api";
  const typed = (entry as { type?: string }).type;
  if (typed === "login") return "login";
  const group = entry.customGroup || entry.folder || "identifiants";
  if (group === "identifiants") return "login";
  return "other";
}

/**
 * One line of the request review card: everything the mandate will carry for
 * that entry, and nothing that is a secret.
 */
export interface MandateReviewRow {
  entryId: string;
  label: string;
  kind: MandateReviewKind;
  /** Allowed domains as they will be sealed (blank = no restriction). */
  domains: string;
  bin: string;
  argvPrefix: string;
  /** Requested domains replaced by the entry service URL, as a suggestion. */
  suggestedDomains: string[] | undefined;
}

export interface MandateReview {
  rows: MandateReviewRow[];
  ttlDays: number;
  /** Requested entries this vault does not hold (never invented). */
  missingEntryIds: string[];
  /** At least one row's domains were replaced by the entry service URL. */
  domainsAdjusted: boolean;
}

/**
 * The request card the extension shows instead of the emission form: one row
 * per requested entry, built from the same prefill the form would have used,
 * so reviewing and editing can never disagree.
 */
export function mandateReviewFromPrefill(
  prefill: MandateRequestPrefill,
  vaultEntries: CoreVaultEntry[]
): MandateReview {
  const byId = new Map(vaultEntries.map((entry) => [entry.id, entry]));
  const adjustments = new Map(
    prefill.prefixAdjustments.map((adjustment) => [
      adjustment.entryId,
      [...adjustment.suggestedPrefixes]
    ])
  );
  const rows: MandateReviewRow[] = [];
  for (const selection of Object.values(prefill.selections)) {
    const entry = byId.get(selection.entryId);
    if (entry === undefined) continue;
    rows.push({
      entryId: entry.id,
      label: getEntryDisplayName(entry),
      kind: mandateReviewKind(entry),
      domains: selection.urlPrefixes ?? "",
      bin: selection.bin,
      argvPrefix: selection.argvPrefix,
      suggestedDomains: adjustments.get(entry.id)
    });
  }
  return {
    rows,
    ttlDays: prefill.ttlDays,
    missingEntryIds: [...prefill.missingEntryIds],
    domainsAdjusted: prefill.prefixAdjustments.length > 0
  };
}

/** A passkey is never delegatable to an agent (the CLI refuses it too). */
function isPasskeyEntry(entry: CoreVaultEntry): boolean {
  const typed = (entry as { type?: string }).type;
  if (typed === "passkey") return true;
  return (entry.customGroup || entry.folder || "identifiants") === "passkeys";
}

/**
 * Entries the mandate screen lists: only the "api" category by default (the
 * vault holds hundreds of logins that have nothing to do with an agent); the
 * "show all" toggle reveals every non-passkey entry, API ones first, exactly
 * like the CLI multiselect.
 */
export function mandateEntries(
  entries: CoreVaultEntry[],
  showAllEntries: boolean
): CoreVaultEntry[] {
  const delegatable = entries.filter((entry) => !isPasskeyEntry(entry));
  if (!showAllEntries) {
    return delegatable.filter((entry) => isApiEntry(entry as ApiEntryLike));
  }
  const api = delegatable.filter((entry) => isApiEntry(entry as ApiEntryLike));
  const rest = delegatable.filter((entry) => !isApiEntry(entry as ApiEntryLike));
  return [...api, ...rest];
}

/**
 * Selected entries whose own service URL is outside the final domain
 * allowlist of their rules: the mandate would be silently unusable for them.
 * Used by the issuance warning; never blocks on its own.
 */
export function prefixMismatchedEntries(
  entries: CoreVaultEntry[],
  commands: AgentMandateAllowedCommand[]
): CoreVaultEntry[] {
  return entries.filter((entry) => {
    const prefixes: string[] = [];
    for (const rule of commands) {
      if (rule.entryId !== entry.id) continue;
      for (const prefix of rule.allowedUrlPrefixes ?? []) {
        if (!prefixes.includes(prefix)) prefixes.push(prefix);
      }
    }
    return !entryUrlMatchesPrefixes(entry.url, prefixes);
  });
}

export interface CreateAgentMandateParams {
  session: Pick<AgentMandateSession, "agentPublicKeyHex" | "agentDeviceName">;
  /** Full vault listing; only the selected ids are sealed. */
  vaultEntries: CoreVaultEntry[];
  selections: AgentMandateSelection[];
  /** Defaults to {@link DEFAULT_AGENT_MANDATE_TTL_MS} (30 days). */
  ttlMs?: number;
  now?: number;
  /** Injectable for tests; defaults to the core implementation. */
  issueMandate?: typeof issueAgentMandate;
}

/**
 * Seals the selected entries for the CLI key. The payload scope is derived
 * from `selections`, so `scope.entries` and the carried entries can never
 * disagree.
 */
export function createAgentMandate(
  params: CreateAgentMandateParams
): IssuedAgentMandate {
  const { session, selections } = params;

  // Fail-closed before anything else: an interpreter can never be delegated
  // to, whatever the rest of the selection says.
  for (const selection of selections) {
    if (!isPresetSelection(selection)) {
      assertAllowedAgentBin(selection.bin.trim());
    }
  }

  if (!canIssueMandate(selections)) {
    throw new Error("sélectionnez une entrée et le binaire autorisé");
  }

  const byId = new Map(params.vaultEntries.map((entry) => [entry.id, entry]));
  const entries: CoreVaultEntry[] = [];
  for (const selection of selections) {
    const entry = byId.get(selection.entryId);
    if (entry === undefined) {
      throw new Error("entrée introuvable dans le coffre");
    }
    entries.push(entry);
  }

  const issue = params.issueMandate ?? issueAgentMandate;
  const ttlMs = params.ttlMs ?? DEFAULT_AGENT_MANDATE_TTL_MS;
  const now = params.now ?? Date.now();

  const file = issue(session.agentPublicKeyHex, {
    agent: session.agentDeviceName,
    entries,
    ttlMs,
    now,
    allowedCommands: toAllowedCommands(selections)
  });

  return { file, issuedAt: now, expiresAt: now + ttlMs };
}

/**
 * Parses the pasted `vk-pair://` URI of an agent mandate session.
 *
 * The terminal prints the URI inside its QR/ASCII output, so the pasted text
 * may carry surrounding lines: the URI token is extracted, then validated by
 * the core parser (session id length, 130-hex key).
 *
 * Fail-closed: anything that is not a well-formed pair URI (wrong scheme,
 * missing session, wrong key length, non-hex key) is refused with an explicit
 * message, never a silent fallback to the manual flow.
 */
export function parseAgentMandateUri(
  raw: string
): { sessionId: string; publicKeyHex: string; } {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("URI pair vide");
  }
  const candidate = trimmed.match(/vk-pair:\/\/[^\s"'<>]+/)?.[0] ?? trimmed;
  const parsed = parsePairUri(candidate);
  if (!parsed) {
    throw new Error("URI pair invalide : format vk-pair://<session>/<clé> attendu");
  }
  return parsed;
}

export interface SendAgentMandateParams {
  session: AgentMandateSession;
  file: AgentMandateFile;
  apiBase?: string;
  fetchImpl?: PairFetch;
  keypair?: PairKeypair;
}

/**
 * Encrypts the mandate for the pair session, then writes it to the relay with
 * the same shape the web/extension pair clients use. Only the sealed file
 * leaves the extension: the relay sees neither entry fields nor the scope.
 */
export async function sendAgentMandate(
  params: SendAgentMandateParams
): Promise<void> {
  const base = (params.apiBase ?? AGENT_MANDATE_API_BASE).replace(/\/+$/, "");
  const doFetch = params.fetchImpl ?? (fetch as unknown as PairFetch);
  const keypair = params.keypair ?? generatePairKeypair();

  const sharedSecret = derivePairSecret(
    keypair.privateKey,
    params.session.agentPublicKeyHex
  );
  const encryptedPayload = encryptForPair(
    JSON.stringify(params.file),
    sharedSecret
  );

  const res = await doFetch(
    `${base}/api/pair/${encodeURIComponent(params.session.sessionId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourcePublicKeyHex: keypair.publicKeyHex,
        encryptedPayload
      })
    }
  );

  if (!res.ok) {
    throw new Error(`envoi du mandat refusé (HTTP ${res.status})`);
  }
}

export interface FetchAgentMandateSessionParams {
  sessionId: string;
  /** Public key read from the pasted URI; the relay must agree with it. */
  expectedPublicKeyHex: string;
  apiBase?: string;
  fetchImpl?: PairFetch;
}

/**
 * Reads the CLI device name from the relay session and refuses anything that
 * is not a `mode: "receive"` session for the key carried by the URI.
 */
export async function fetchAgentMandateSession(
  params: FetchAgentMandateSessionParams
): Promise<AgentMandateSession> {
  const base = (params.apiBase ?? AGENT_MANDATE_API_BASE).replace(/\/+$/, "");
  const doFetch = params.fetchImpl ?? (fetch as unknown as PairFetch);

  const res = await doFetch(
    `${base}/api/pair/${encodeURIComponent(params.sessionId)}`
  );
  if (res.status === 404 || res.status === 410) {
    throw new Error("session pair expirée");
  }
  if (!res.ok) {
    throw new Error(`session pair illisible (HTTP ${res.status})`);
  }

  const body = (await res.json()) as {
    targetPublicKeyHex?: unknown;
    targetDeviceName?: unknown;
    mode?: unknown;
    request?: unknown;
  };

  if (body.mode !== "receive") {
    throw new Error("ce QR n'attend pas de mandat");
  }

  const targetPublicKeyHex =
    typeof body.targetPublicKeyHex === "string" ? body.targetPublicKeyHex : "";
  if (targetPublicKeyHex.toLowerCase() !== params.expectedPublicKeyHex.toLowerCase()) {
    throw new Error("la clé de l'URI ne correspond pas à la session pair");
  }

  const agentDeviceName =
    typeof body.targetDeviceName === "string" ? body.targetDeviceName.trim() : "";
  if (agentDeviceName.length === 0) {
    throw new Error("session pair sans nom d'appareil");
  }

  return {
    sessionId: params.sessionId,
    agentPublicKeyHex: params.expectedPublicKeyHex,
    agentDeviceName,
    // Fail-closed: a malformed or hostile request is dropped, the screen then
    // keeps the manual flow instead of showing a half-parsed selection.
    request: parseAgentMandateRequest(body.request) ?? undefined
  };
}

export interface IssueAndSendAgentMandateParams
  extends CreateAgentMandateParams,
  Omit<SendAgentMandateParams, "file" | "session"> {
  session: AgentMandateSession;
}

/** Issue then push in one call, the way the panel performs an issuance. */
export async function issueAndSendAgentMandate(
  params: IssueAndSendAgentMandateParams
): Promise<IssuedAgentMandate> {
  const issued = createAgentMandate(params);
  await sendAgentMandate({
    session: params.session,
    file: issued.file,
    apiBase: params.apiBase,
    fetchImpl: params.fetchImpl,
    keypair: params.keypair
  });
  return issued;
}
