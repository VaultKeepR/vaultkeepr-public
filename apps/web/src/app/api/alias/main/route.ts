import { NextRequest, NextResponse } from "next/server";
import { OWNER_ACTIONS, checkDatedOwnerProof } from "@/lib/ownerProof";
import { verifyMessage } from "viem";
import { findUserByWallet, setMainAliasActive } from "@vaultkeepr/alias";
import { verifyAutosaveDelegationSignature } from "@/lib/verifyAutosaveDelegation";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { aliasDbErrorResponse } from "../alias-db-error";



async function verifySignature(
walletAddress: string,
message: string,
signature: string)
: Promise<boolean> {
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

async function verifyDelegation(
walletAddress: string,
delegationSignature: string,
sessionId: string,
expiryTimestamp: number)
: Promise<boolean> {
  return verifyAutosaveDelegationSignature(
    normalizeAndValidateAddress(walletAddress),
    delegationSignature,
    sessionId,
    expiryTimestamp
  );
}

export async function PATCH(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`alias-main:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    walletAddress?: string;
    signature?: string;
    message?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    mainAliasActive?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400 });
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const signature = (body.signature || "").trim();
  const message = (body.message || "").trim();
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;

  if (typeof body.mainAliasActive !== "boolean") {
    return NextResponse.json({ error: "mainAliasActive (boolean) requis" }, { status: 400 });
  }

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400 });
  }

  let valid = false;
  if (delegationSignature && sessionId && expiryTimestamp > 0) {
    valid = await verifyDelegation(walletAddress, delegationSignature, sessionId, expiryTimestamp);
  } else if (signature && message) {
    const dated = await checkDatedOwnerProof({ owner: walletAddress, signature, message, allowed: OWNER_ACTIONS.aliasMain });
    valid = dated.ok || (dated.reason === "not-dated" && (await verifySignature(walletAddress, message, signature)));
  }
  if (!valid) {
    return NextResponse.json(
      { error: delegationSignature ? "Délégation invalide ou expirée" : "signature, message requis ou invalides" },
      { status: 403 }
    );
  }

  try {
    const user = await findUserByWallet(walletAddress);
    if (!user) {
      return NextResponse.json({ error: "Utilisateur non trouvé" }, { status: 404 });
    }

    await setMainAliasActive(user.id, body.mainAliasActive);
    return NextResponse.json({ ok: true, mainAliasActive: body.mainAliasActive });
  } catch (e) {
    return aliasDbErrorResponse(e, "[api/alias/main PATCH]");
  }
}