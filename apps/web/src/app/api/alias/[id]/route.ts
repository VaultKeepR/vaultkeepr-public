import { NextRequest, NextResponse } from "next/server";
import { OWNER_ACTIONS, checkDatedOwnerProof } from "@/lib/ownerProof";
import { verifyMessage } from "viem";
import {
  findUserByWallet,
  setAliasActive,
  deleteAlias } from
"@vaultkeepr/alias";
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

export async function PATCH(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`alias-mod:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const { id } = await params;
  let body: {
    walletAddress?: string;
    signature?: string;
    message?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    active?: boolean;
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
  const active = body.active === true;

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400 });
  }

  let valid = false;
  if (delegationSignature && sessionId && expiryTimestamp > 0) {
    valid = await verifyDelegation(walletAddress, delegationSignature, sessionId, expiryTimestamp);
  } else if (signature && message) {
    const dated = await checkDatedOwnerProof({ owner: walletAddress, signature, message, allowed: OWNER_ACTIONS.aliasToggle });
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

    const ok = await setAliasActive(id, user.id, active);
    if (!ok) {
      return NextResponse.json({ error: "Alias non trouvé" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, active });
  } catch (e) {
    return aliasDbErrorResponse(e, "[api/alias PATCH]");
  }
}

export async function DELETE(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`alias-mod:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const { id } = await params;
  const walletAddress = normalizeAndValidateAddress(request.nextUrl.searchParams.get("wallet") || "");
  const signature = request.nextUrl.searchParams.get("signature") || "";
  const message = request.nextUrl.searchParams.get("message") || "";
  const delegationSignature = request.nextUrl.searchParams.get("delegationSignature") || "";
  const sessionId = request.nextUrl.searchParams.get("sessionId") || "";
  const expiryTimestamp = parseInt(request.nextUrl.searchParams.get("expiryTimestamp") || "0", 10);

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400 });
  }

  let valid = false;
  if (delegationSignature && sessionId && expiryTimestamp > 0) {
    valid = await verifyDelegation(walletAddress, delegationSignature, sessionId, expiryTimestamp);
  } else if (signature && message) {
    const dated = await checkDatedOwnerProof({ owner: walletAddress, signature, message, allowed: OWNER_ACTIONS.aliasDelete });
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

    const ok = await deleteAlias(id, user.id);
    if (!ok) {
      return NextResponse.json({ error: "Alias non trouvé" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return aliasDbErrorResponse(e, "[api/alias DELETE]");
  }
}