import { NextRequest, NextResponse } from "next/server";
import { verifyAutosaveDelegationSignature } from "@/lib/verifyAutosaveDelegation";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { moveDecision } from "@/lib/walletMove";
import { smartAccountOf } from "@/lib/walletNamespace";
import { getCidForWallet, markPointerMoved, persistCidStore, pointerMoved, pointerMovedTo, saLookupSecret } from "../store";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  return getCorsHeaders(request?.headers?.get("origin") ?? null);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Moves a legacy identity (EOA) to its Smart Account (SA). The legacy owner signs the request
 * and names the SA, which must already hold a pointer (the copy). The legacy entry is marked
 * "moved": it stays readable, writes are refused. Nothing is deleted.
 */
export async function POST(request: NextRequest) {
  const headers = corsHeaders(request);
  const rl = await checkRateLimit(`vault-cid-move:${getClientIp(request.headers)}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  if (!saLookupSecret()) {
    return NextResponse.json({ error: "smart account namespace disabled" }, { status: 503, headers });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "body invalide" }, { status: 400, headers });

  const wallet = normalizeAndValidateAddress(String(body.walletAddress ?? ""));
  const target = normalizeAndValidateAddress(String(body.targetSmartAccount ?? ""));
  if (!wallet || !target || wallet === target) {
    return NextResponse.json({ error: "adresse de compte et targetSmartAccount requise" }, { status: 400, headers });
  }

  const delegationSignature = String(body.delegationSignature ?? "");
  const sessionId = String(body.sessionId ?? "");
  const expiryTimestamp = Number(body.expiryTimestamp ?? 0);
  if (!delegationSignature || !sessionId || !expiryTimestamp) {
    return NextResponse.json({ error: "délégation requise" }, { status: 401, headers });
  }
  if (Date.now() >= expiryTimestamp * 1000) {
    return NextResponse.json({ error: "délégation expirée" }, { status: 401, headers });
  }
  const authorized = await verifyAutosaveDelegationSignature(wallet, delegationSignature, sessionId, expiryTimestamp, {
    authType: body.authType ? String(body.authType) : undefined,
  });
  if (!authorized) return NextResponse.json({ error: "non autorisé" }, { status: 401, headers });
  // The target is never trusted from the request: it must be this owner's own Smart Account.
  if (target !== (await smartAccountOf(wallet))) {
    return NextResponse.json({ error: "cible différente de la Smart Account du propriétaire" }, { status: 403, headers });
  }

  const decision = moveDecision({
    hasLegacyPointer: !!getCidForWallet(wallet, "legacy"),
    alreadyMoved: !!pointerMoved(wallet, "legacy"),
    movedTo: pointerMovedTo(wallet, "legacy"),
    target,
    smartAccountHasPointer: !!getCidForWallet(target, "sa"),
  });
  if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status, headers });
  if (!decision.alreadyMoved) {
    markPointerMoved(wallet, "sa", target);
    persistCidStore();
  }
  return NextResponse.json({ moved: "sa", alreadyMoved: decision.alreadyMoved }, { headers });
}
