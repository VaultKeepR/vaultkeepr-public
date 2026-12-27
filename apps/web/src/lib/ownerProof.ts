import { verifyMessage } from "viem";
import { isFreshProof, parseProofMessage } from "./proofMessage";

/**
 * Actions each kind of route accepts for a dated owner proof. A proof for any other action is refused, so a proof
 * made for reading cannot be used to write. Each alias route accepts only its own action; the generic 'alias'
 * is what the mobile client sends for every alias call, until it sends the specific names.
 */
export const OWNER_ACTIONS = {
  read: ["read"],
  upload: ["upload"],
  unpin: ["unpin"],
  licence: ["licence"],
  aliasList: ["alias", "alias-list"],
  aliasCreate: ["alias", "alias-create", "alias-entry"],
  aliasMain: ["alias", "alias-main"],
  aliasToggle: ["alias", "alias-toggle"],
  aliasDelete: ["alias", "alias-delete"],
  cloudUpload: ["cloud-upload"],
  cloudDelete: ["cloud-delete"],
  legacyBeneficiaries: ["legacy-beneficiaries"],
  legacyEnvelope: ["legacy-envelope"],
  legacyLatest: ["legacy-latest"],
  legacyInvite: ["legacy-invite"],
  legacyInviteToken: ["legacy-invite-token"],
  legacyActivate: ["legacy-activate"],
  legacyEncode: ["legacy-encode"],
  legacyClaimInvite: ["legacy-claim-invite"],
} as const;

/** The dated pointer update: 'VaultKeepR CID Update:<cid>:<ms>'. The CID is bound in the message. */
export const CID_UPDATE_PREFIX = "VaultKeepR CID Update:";

export type OwnerProofResult =
  | { ok: true; mode: "dated" }
  | { ok: false; reason: "not-dated" | "address" | "action" | "cid" | "stale" | "signature" };

export function parseCidUpdateMessage(message: string): { cid: string; timestampMs: number } | null {
  if (!message.startsWith(CID_UPDATE_PREFIX)) return null;
  const rest = message.slice(CID_UPDATE_PREFIX.length);
  const cut = rest.lastIndexOf(":");
  if (cut <= 0) return null;
  const cid = rest.slice(0, cut);
  const time = rest.slice(cut + 1);
  if (!/^[A-Za-z0-9]+$/.test(cid) || !/^\d{1,16}$/.test(time)) return null;
  return { cid, timestampMs: Number(time) };
}

/** True for any message in a dated format. Such a message is never checked by a legacy rule. */
export function isDatedMessage(message: string): boolean {
  return parseProofMessage(message) !== null || parseCidUpdateMessage(message) !== null;
}

async function signedBy(owner: string, signature: string, message: string): Promise<boolean> {
  return verifyMessage({
    address: owner as `0x${string}`,
    message,
    signature: signature as `0x${string}`,
  }).catch(() => false);
}

/**
 * Checks a dated owner proof: the message names this account and an allowed action, it is inside the window, and
 * the account signed it. A message that is not in the dated format returns "not-dated".
 */
export async function checkDatedOwnerProof(input: {
  owner: string;
  signature: string;
  message: string;
  allowed: readonly string[];
  nowMs?: number;
}): Promise<OwnerProofResult> {
  const parsed = parseProofMessage(input.message);
  if (!parsed) return { ok: false, reason: "not-dated" };
  if (parsed.address.toLowerCase() !== input.owner.toLowerCase()) return { ok: false, reason: "address" };
  if (!input.allowed.includes(parsed.action)) return { ok: false, reason: "action" };
  if (!isFreshProof(parsed.timestampMs, input.nowMs ?? Date.now())) return { ok: false, reason: "stale" };
  if (!(await signedBy(input.owner, input.signature, input.message))) return { ok: false, reason: "signature" };
  return { ok: true, mode: "dated" };
}

/**
 * Checks a dated pointer update: the CID in the message is the CID being published, the message is inside the window,
 * and the account signed it. A message that is not in the dated CID format returns "not-dated".
 */
export async function checkDatedCidUpdate(input: {
  owner: string;
  cid: string;
  signature: string;
  message: string;
  nowMs?: number;
}): Promise<OwnerProofResult> {
  const parsed = parseCidUpdateMessage(input.message);
  if (!parsed) return { ok: false, reason: "not-dated" };
  if (parsed.cid !== input.cid) return { ok: false, reason: "cid" };
  if (!isFreshProof(parsed.timestampMs, input.nowMs ?? Date.now())) return { ok: false, reason: "stale" };
  if (!(await signedBy(input.owner, input.signature, input.message))) return { ok: false, reason: "signature" };
  return { ok: true, mode: "dated" };
}
