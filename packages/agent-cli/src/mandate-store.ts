import {
  openAgentMandate,
  type AgentMandateFile,
  type AgentMandatePayload,
  type VaultEntry
} from "@vaultkeepr/core";
import { configPaths, readTextFile, writePrivateFile } from "./config";

export interface AgentKeyFile {
  version: 1;
  privateKeyHex: string;
}

function isMandateFile(value: unknown): value is AgentMandateFile {
  const data = value as AgentMandateFile | null;
  return (
    typeof data === "object" &&
    data !== null &&
    data.version === 1 &&
    data.kind === "agent-mandate" &&
    typeof data.issuerPublicKey === "string" &&
    typeof data.box === "string"
  );
}

/** Stores the received mandate and its agent key, both owner-only. */
export async function saveMandate(
  dir: string,
  mandate: AgentMandateFile,
  privateKey: Uint8Array
): Promise<void> {
  const paths = configPaths(dir);
  const keyFile: AgentKeyFile = {
    version: 1,
    privateKeyHex: Buffer.from(privateKey).toString("hex")
  };
  await writePrivateFile(paths.mandatePath, `${JSON.stringify(mandate, null, 2)}\n`);
  await writePrivateFile(paths.keyPath, `${JSON.stringify(keyFile, null, 2)}\n`);
}

export async function loadMandateFile(dir: string): Promise<AgentMandateFile> {
  const paths = configPaths(dir);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readTextFile(paths.mandatePath));
  } catch {
    throw new Error(
      `no readable mandate in ${paths.mandatePath}: run "vaultkeepr-agent init"`
    );
  }
  if (!isMandateFile(parsed)) {
    throw new Error(`invalid mandate in ${paths.mandatePath}`);
  }
  return parsed;
}

export async function loadAgentPrivateKey(dir: string): Promise<Uint8Array> {
  const paths = configPaths(dir);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readTextFile(paths.keyPath));
  } catch {
    throw new Error(
      `no readable agent key in ${paths.keyPath}: run "vaultkeepr-agent init"`
    );
  }
  const keyFile = parsed as AgentKeyFile | null;
  if (
    typeof keyFile !== "object" ||
    keyFile === null ||
    typeof keyFile.privateKeyHex !== "string" ||
    !/^[0-9a-f]{64}$/i.test(keyFile.privateKeyHex)
  ) {
    throw new Error(`invalid agent key in ${paths.keyPath}`);
  }
  return new Uint8Array(Buffer.from(keyFile.privateKeyHex, "hex"));
}

/** Opens the stored mandate: refuses an expired mandate or a wrong key. */
export async function openStoredMandate(
  dir: string,
  now: number = Date.now()
): Promise<AgentMandatePayload> {
  const mandate = await loadMandateFile(dir);
  const privateKey = await loadAgentPrivateKey(dir);
  return openAgentMandate(mandate, privateKey, { now });
}

/** Human label of an entry; never a secret. */
export function entryLabel(entry: VaultEntry): string {
  const candidates = [entry.title, entry.username, entry.url, entry.folder];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return entry.id;
}

/**
 * Expiry of an entry, derived from its password age policy when the vault has
 * one. `null` when the entry carries no expiry of its own.
 */
export function entryExpiresAt(entry: VaultEntry): number | null {
  if (
    typeof entry.passwordChangedAt !== "number" ||
    typeof entry.passwordMaxAgeDays !== "number" ||
    entry.passwordMaxAgeDays <= 0
  ) {
    return null;
  }
  const changedAt =
    entry.passwordChangedAt < 1e12
      ? entry.passwordChangedAt * 1000
      : entry.passwordChangedAt;
  return changedAt + entry.passwordMaxAgeDays * 24 * 60 * 60 * 1000;
}
