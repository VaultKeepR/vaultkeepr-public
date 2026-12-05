/**
 * Non-secret projection of a vault, shared by the two CLI packages: the human
 * `vaultkeeper` client writes it next to its sealed local vault, the scoped
 * `vaultkeeper-agent` client reads it to warn when a mandate's sealed snapshot
 * has diverged from the synced vault.
 *
 * The file holds ids, labels, service URLs and edit timestamps only. It must
 * never carry a password, a note, a TOTP secret or any other vault value: the
 * agent CLI has no business holding vault secrets and the threat model forbids
 * any plaintext read path.
 */
export const AGENT_VAULT_SUMMARY_FILENAME = "vault-summary.json";

/** Shape revision of the summary file. */
export const AGENT_VAULT_SUMMARY_VERSION = 1 as const;

export interface AgentVaultSummaryEntry {
  id: string;
  /** Human label (title, else username, else URL, else a short id). */
  label: string;
  /** Service URL of the entry; null when it has none. */
  url: string | null;
  /** Last edit of this entry in ms since epoch, when the client recorded one. */
  modifiedAt: number | null;
}

export interface AgentVaultSummary {
  version: typeof AGENT_VAULT_SUMMARY_VERSION;
  /** When the source vault was last saved locally. */
  savedAt: number;
  entries: AgentVaultSummaryEntry[];
}

function isSummaryEntry(value: unknown): value is AgentVaultSummaryEntry {
  const entry = value as AgentVaultSummaryEntry | null;
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof entry.id === "string" &&
    typeof entry.label === "string" &&
    (entry.url === null || typeof entry.url === "string") &&
    (entry.modifiedAt === null || typeof entry.modifiedAt === "number")
  );
}

/** Validates a parsed summary; an unknown shape is refused, never guessed. */
export function isAgentVaultSummary(value: unknown): value is AgentVaultSummary {
  const summary = value as AgentVaultSummary | null;
  return (
    typeof summary === "object" &&
    summary !== null &&
    summary.version === AGENT_VAULT_SUMMARY_VERSION &&
    typeof summary.savedAt === "number" &&
    Array.isArray(summary.entries) &&
    summary.entries.every(isSummaryEntry)
  );
}

/** Parses and validates the summary file; null on malformed content. */
export function parseAgentVaultSummary(raw: string): AgentVaultSummary | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return isAgentVaultSummary(parsed) ? parsed : null;
}