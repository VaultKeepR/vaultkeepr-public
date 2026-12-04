import { join } from "node:path";
import {
  AGENT_VAULT_SUMMARY_FILENAME,
  AGENT_VAULT_SUMMARY_VERSION,
  type AgentVaultSummary,
  type AgentVaultSummaryEntry,
  type Vault,
  type VaultEntry
} from "@vaultkeepr/core";
import { writePrivateFile } from "./config";
import { entryLabel } from "./entries";

/**
 * Writes the non-secret projection of the local vault next to `vault.json`
 * (see `@vaultkeepr/core`'s `agent-vault-summary`). The scoped agent CLI
 * consumes it to warn when a mandate's sealed snapshot no longer matches the
 * synced vault; the sealed vault itself stays out of the agent's reach.
 *
 * It carries ids, labels, service URLs and edit timestamps only — never a
 * password, a note or a TOTP secret.
 */
export const VAULT_SUMMARY_FILENAME = AGENT_VAULT_SUMMARY_FILENAME;

export function vaultSummaryPath(dir: string): string {
  return join(dir, AGENT_VAULT_SUMMARY_FILENAME);
}

function summariseEntry(entry: VaultEntry): AgentVaultSummaryEntry {
  return {
    id: entry.id,
    label: entryLabel(entry),
    url: typeof entry.url === "string" && entry.url !== "" ? entry.url : null,
    modifiedAt: typeof entry.modifiedAt === "number" ? entry.modifiedAt : null
  };
}

/** Builds the summary of a vault as of `savedAt`. */
export function buildVaultSummary(
  vault: Vault,
  savedAt: number = Date.now()
): AgentVaultSummary {
  return {
    version: AGENT_VAULT_SUMMARY_VERSION,
    savedAt,
    entries: vault.entries.map(summariseEntry)
  };
}

/** Writes the derived summary, owner-only, next to the sealed vault file. */
export async function writeVaultSummary(
  dir: string,
  vault: Vault,
  savedAt: number = Date.now()
): Promise<void> {
  await writePrivateFile(
    vaultSummaryPath(dir),
    `${JSON.stringify(buildVaultSummary(vault, savedAt))}\n`
  );
}