import { verifyMessage } from "viem";
import { verifyAutosaveDelegationSignature } from "@/lib/verifyAutosaveDelegation";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { checkDatedOwnerProof, isDatedMessage } from "@/lib/ownerProof";

export interface WalletAuthBody {
  walletAddress?: string;
  delegationSignature?: string;
  sessionId?: string;
  expiryTimestamp?: number;
  signature?: string;
  message?: string;
  authType?: string;
}

export interface WalletAuthInput {
  walletAddress: string;
  delegationSignature: string;
  sessionId: string;
  expiryTimestamp: number;
  walletSig: string;
  walletMsg: string;
  authType?: string;
}

export interface DelegationAuthResult {
  ok: boolean;
  crashed: boolean;
  expired: boolean;
}

export function extractWalletCredentials(body: WalletAuthBody): WalletAuthInput {
  return {
    walletAddress: normalizeAndValidateAddress(body.walletAddress || ""),
    delegationSignature: (body.delegationSignature || "").trim(),
    sessionId: (body.sessionId || "").trim(),
    expiryTimestamp: typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0,
    walletSig: (body.signature || "").trim(),
    walletMsg: (body.message || "").trim(),
    authType: body.authType || undefined
  };
}

export async function verifyDelegationForAuth(
  enabled: boolean,
  walletAddress: string,
  delegationSignature: string,
  sessionId: string,
  expiryTimestamp: number,
  opts: { authType?: string } = {}
): Promise<DelegationAuthResult> {
  if (
    !enabled ||
    !walletAddress ||
    !delegationSignature ||
    !sessionId ||
    !Number.isFinite(expiryTimestamp) ||
    expiryTimestamp <= 0
  ) {
    return { ok: false, crashed: false, expired: false };
  }
  if (Date.now() >= expiryTimestamp * 1000) {
    return { ok: false, crashed: false, expired: true };
  }
  try {
    const ok = await verifyAutosaveDelegationSignature(
      walletAddress,
      delegationSignature,
      sessionId,
      expiryTimestamp,
      opts
    );
    return { ok, crashed: false, expired: false };
  } catch {
    return { ok: false, crashed: true, expired: false };
  }
}

export async function verifyDelegationSignatureSafe(
  enabled: boolean,
  walletAddress: string,
  delegationSignature: string,
  sessionId: string,
  expiryTimestamp: number,
  opts: { authType?: string } = {}
): Promise<boolean> {
  return (await verifyDelegationForAuth(enabled, walletAddress, delegationSignature, sessionId, expiryTimestamp, opts)).ok;
}

export async function verifyLegacyMessageSafe(
  enabled: boolean,
  walletAddress: string,
  message: string,
  signature: string
): Promise<boolean> {
  if (!enabled || !walletAddress || !message || !signature) return false;
  try {
    return await verifyMessage({
      address: walletAddress as `0x${string}`,
      message,
      signature: signature as `0x${string}`
    });
  } catch {
    return false;
  }
}

/**
 * Shared owner/delegation verification for routes that accept a delegation, a
 * dated owner proof, or the legacy signed message. The absent-credential
 * cases return before any verifier is called; all verification outcomes then
 * feed an explicit selection, preserving the original precedence.
 */
export async function checkOwnerRequestAccess(input: {
  walletAddress: string;
  delegationSignature: string;
  sessionId: string;
  expiryTimestamp: number;
  signature: string;
  message: string;
  allowed: readonly string[];
  authType?: string;
}): Promise<boolean> {
  const {
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    signature,
    message,
    allowed,
    authType
  } = input;
  const hasDelegation = Boolean(delegationSignature && sessionId && expiryTimestamp > 0);
  const delegationOk = await verifyDelegationSignatureSafe(
    hasDelegation,
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    { authType }
  );
  const datedCandidate = !hasDelegation && Boolean(signature && message && isDatedMessage(message));
  const dated = await checkDatedOwnerProof({
    owner: walletAddress,
    signature: datedCandidate ? signature : "",
    message: datedCandidate ? message : "",
    allowed
  });
  const legacyEnabled =
    !hasDelegation &&
    Boolean(signature && message) &&
    !dated.ok &&
    dated.reason === "not-dated";
  const legacyOk = await verifyLegacyMessageSafe(legacyEnabled, walletAddress, message, signature);
  if (hasDelegation) return delegationOk;
  if (!signature || !message) return false;
  return dated.ok || (dated.reason === "not-dated" && legacyOk);
}

export async function verifyWalletAuth(
  input: WalletAuthInput,
  allowed?: readonly string[]
): Promise<boolean> {
  const { walletAddress, delegationSignature, sessionId, expiryTimestamp, walletSig, walletMsg, authType } = input;
  if (!walletAddress) return false;

  const hasDelegation = Boolean(delegationSignature && sessionId && expiryTimestamp > 0);
  const delegation = await verifyDelegationForAuth(
    hasDelegation,
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    { authType }
  );
  const datedMessage = Boolean(walletSig && walletMsg && isDatedMessage(walletMsg));
  const datedCandidate =
    !delegation.ok && !delegation.crashed && datedMessage && allowed !== undefined;
  const dated = await checkDatedOwnerProof({
    owner: walletAddress,
    signature: datedCandidate ? walletSig : "",
    message: datedCandidate ? walletMsg : "",
    allowed: allowed ?? []
  });
  const legacyEnabled =
    !delegation.ok && !delegation.crashed && !datedMessage && Boolean(walletSig && walletMsg);
  const legacyOk = await verifyLegacyMessageSafe(legacyEnabled, walletAddress, walletMsg, walletSig);

  if (delegation.ok) return true;
  if (delegation.crashed) return false;
  if (datedMessage) {
    if (!allowed) return false;
    return dated.ok;
  }
  if (walletSig && walletMsg) return legacyOk;
  return false;
}

/** Enabled-gated wallet verification for a route branch; the guard precedes the call. */
export async function checkWalletAccess(
  enabled: boolean,
  input: WalletAuthInput,
  allowed?: readonly string[]
): Promise<boolean> {
  if (!enabled) return false;
  return verifyWalletAuth(input, allowed);
}

export function cloudUploadMessage(walletAddress: string): string {
  return `VaultKeepR Cloud Upload:${walletAddress.trim().toLowerCase()}`;
}

export function cloudDeleteMessage(walletAddress: string, cids: string[]): string {
  const sorted = cids.map((c) => c.trim()).sort().join(",");
  return `VaultKeepR Cloud Delete:${walletAddress.trim().toLowerCase()}:${sorted}`;
}
