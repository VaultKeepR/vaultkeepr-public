import type { NextRequest } from "next/server";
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

export function extractWalletAuth(body: WalletAuthBody): WalletAuthInput {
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

export async function verifyWalletAuth(
  input: WalletAuthInput,
  allowed?: readonly string[]
): Promise<boolean> {
  const { walletAddress, delegationSignature, sessionId, expiryTimestamp, walletSig, walletMsg, authType } = input;
  if (!walletAddress) return false;

  if (delegationSignature && sessionId && expiryTimestamp > 0) {
    if (Date.now() >= expiryTimestamp * 1000) return false;
    try {
      if (await verifyAutosaveDelegationSignature(walletAddress, delegationSignature, sessionId, expiryTimestamp, { authType })) {
        return true;
      }
    } catch {
      return false;
    }
  }

  // A dated proof is checked by its own rule (action, window, signature); the legacy rule never sees it.
  if (walletSig && walletMsg && isDatedMessage(walletMsg)) {
    if (!allowed) return false;
    return (await checkDatedOwnerProof({ owner: walletAddress, signature: walletSig, message: walletMsg, allowed })).ok;
  }
  if (walletSig && walletMsg) {
    try {
      const { createPublicClient, http } = await import("viem");
      const { base } = await import("viem/chains");
      const pubClient = createPublicClient({ chain: base, transport: http() });
      return await pubClient.verifyMessage({
        address: walletAddress as `0x${string}`,
        message: walletMsg,
        signature: walletSig as `0x${string}`
      });
    } catch {
      return false;
    }
  }

  return false;
}

export function cloudUploadMessage(walletAddress: string): string {
  return `VaultKeepR Cloud Upload:${walletAddress.trim().toLowerCase()}`;
}

export function cloudDeleteMessage(walletAddress: string, cids: string[]): string {
  const sorted = cids.map((c) => c.trim()).sort().join(",");
  return `VaultKeepR Cloud Delete:${walletAddress.trim().toLowerCase()}:${sorted}`;
}
