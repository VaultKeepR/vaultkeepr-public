import { NextRequest, NextResponse } from "next/server";
import { OWNER_ACTIONS } from "@/lib/ownerProof";
import { checkOwnerRequestAccess } from "@/lib/walletAuth";
import {
  findUserByWallet,
  setAliasActive,
  deleteAlias } from
"@vaultkeepr/alias";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { aliasDbErrorResponse } from "../alias-db-error";



export async function PATCH(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`alias-mod:${ip}`, { max: 10, windowMs: 60_000 });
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

  const valid = await checkOwnerRequestAccess({
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    signature,
    message,
    allowed: OWNER_ACTIONS.aliasToggle
  });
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
  const rl = await checkRateLimit(`alias-mod:${ip}`, { max: 10, windowMs: 60_000 });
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

  const valid = await checkOwnerRequestAccess({
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    signature,
    message,
    allowed: OWNER_ACTIONS.aliasDelete
  });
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