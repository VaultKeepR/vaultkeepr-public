import { join } from "node:path";
import { homedir } from "node:os";
import { readFile } from "node:fs/promises";
import {
  AGENT_VAULT_SUMMARY_FILENAME,
  parseAgentVaultSummary,
  type AgentMandatePayload,
  type AgentVaultSummary,
  type VaultEntry
} from "@vaultkeepr/core";
import { entryLabel } from "./mandate-store";

/**
 * Mandate-versus-vault comparison.
 *
 * A mandate is a sealed SNAPSHOT of entries taken when the phone issued it. The
 * agent keeps running with that snapshot until the mandate expires, so an entry
 * edited afterwards is invisible to the agent and the failures it produces
 * (refused URL, dead value) carry no explanation.
 *
 * This module reads the non-secret summary the human `vaultkeeper` client
 * writes next to its sealed local vault and reports the divergences as
 * warnings. Hard constraints:
 *
 * - local only: no network call, no telemetry, nothing leaves the machine;
 * - never a value: the summary carries no secret, and the messages only name
 *   the entry (label, id, timestamps, service URLs - all already public in
 *   `vaultkeeper-agent list`);
 * - silent when the machine was never paired: no summary file, no warning.
 */

export const VAULT_CONFIG_DIR_ENV = "VK_CONFIG_DIR";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Warn once the mandate has this many days (or fewer) left. */
export const MANDATE_EXPIRY_WARNING_DAYS = 7;

export type MandateFindingKind =
  | "expiring"
  | "entry-modified"
  | "entry-removed"
  | "url-changed";

export interface MandateFinding {
  kind: MandateFindingKind;
  /** Entry the finding is about; absent for a mandate-wide expiry warning. */
  entryId?: string;
  label?: string;
  /** Epoch ms of the event the finding is about (edit, or expiry date). */
  at?: number;
  /** Ready-to-print French warning; never contains a secret. */
  message: string;
}

/** `~/.config/vaultkeeper`, overridable like the human client's own paths. */
export function vaultConfigDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[VAULT_CONFIG_DIR_ENV];
  if (typeof override === "string" && override.trim() !== "") {
    return override;
  }
  return join(homedir(), ".config", "vaultkeeper");
}

/**
 * Reads the derived vault summary, or null when this machine has no paired
 * vault (or an unreadable one). Never throws: a missing summary means the
 * agent stays silent, exactly like before this warning existed.
 */
export async function readVaultSummary(
  dir: string = vaultConfigDir()
): Promise<AgentVaultSummary | null> {
  let raw: string;
  try {
    raw = await readFile(join(dir, AGENT_VAULT_SUMMARY_FILENAME), "utf8");
  } catch {
    return null;
  }
  return parseAgentVaultSummary(raw);
}

/** `27/11 03:11` in local time, the format Justin sees on the phone. */
export function formatFindingDate(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function daysBetween(from: number, to: number): number {
  return Math.floor((to - from) / DAY_MS);
}

function mandateEntryLabel(entry: VaultEntry | undefined, id: string): string {
  if (entry === undefined) return id;
  return entryLabel(entry);
}

function displayUrl(url: string | null): string {
  return url === null || url === "" ? "aucune" : url;
}

/**
 * All the divergences to report for one opened mandate.
 *
 * `summary === null` means no paired vault on this machine: only the expiry
 * warning can be produced.
 */
export function detectMandateFindings(
  payload: AgentMandatePayload,
  summary: AgentVaultSummary | null,
  now: number
): MandateFinding[] {
  const findings: MandateFinding[] = [];
  if (summary !== null) {
    const byId = new Map(summary.entries.map((entry) => [entry.id, entry]));
    for (const entryId of payload.scope.entries) {
      const vaultEntry = payload.entries.find((entry) => entry.id === entryId);
      const label = mandateEntryLabel(vaultEntry, entryId);
      const current = byId.get(entryId);
      if (current === undefined) {
        findings.push({
          kind: "entry-removed",
          entryId,
          label,
          message:
            `⚠ entry "${label}" absent from the synced vault ` +
            `(deleted?) — the mandate still seals it; ` +
            `re-issue from the phone.`
        });
        continue;
      }
      const mandateUrl = vaultEntry?.url ?? "";
      const vaultUrl = current.url ?? "";
      if (mandateUrl !== vaultUrl) {
        findings.push({
          kind: "url-changed",
          entryId,
          label,
          message:
            `⚠ entry "${label}": the URL changed since the mandate was issued ` +
            `(mandate: ${displayUrl(mandateUrl)}; vault: ${displayUrl(vaultUrl)}) — ` +
            `re-issue from the phone.`
        });
      }
      const modifiedAt = current.modifiedAt;
      if (modifiedAt !== null && modifiedAt > payload.issuedAt) {
        findings.push({
          kind: "entry-modified",
          entryId,
          label,
          at: modifiedAt,
          message:
            `⚠ entry "${label}" modified on ${formatFindingDate(modifiedAt)} ` +
            `after the mandate was issued (${formatFindingDate(payload.issuedAt)}) ` +
            `— re-issue from the phone.`
        });
      }
    }
  }

  const daysLeft = daysBetween(now, payload.expiresAt);
  if (daysLeft <= MANDATE_EXPIRY_WARNING_DAYS) {
    const left =
      daysLeft <= 0
        ? "less than a day"
        : `${daysLeft} day${daysLeft > 1 ? "s" : ""}`;
    findings.push({
      kind: "expiring",
      at: payload.expiresAt,
      message:
        `⚠ the mandate expires on ${formatFindingDate(payload.expiresAt)} ` +
        `(${left} left) — ` +
        `re-issue from the phone.`
    });
  }

  return findings;
}

/** Machine-readable form for `list --json`; same content, no formatting. */
export function findingToJson(
  finding: MandateFinding
): Record<string, unknown> {
  return {
    kind: finding.kind,
    ...(finding.entryId === undefined ? {} : { entryId: finding.entryId }),
    ...(finding.label === undefined ? {} : { label: finding.label }),
    ...(finding.at === undefined ? {} : { at: finding.at }),
    message: finding.message
  };
}