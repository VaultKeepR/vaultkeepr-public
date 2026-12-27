import { NextRequest, NextResponse } from "next/server";
import { verifyAutosaveDelegationSignature } from "@/lib/verifyAutosaveDelegation";
import { OWNER_ACTIONS, checkDatedOwnerProof, isDatedMessage } from "@/lib/ownerProof";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { unpinCid } from "../unpin";
import { pinataUnpin } from "../pinata";
import { walletOwnsCid } from "../../vault-cid/store";
import { isFragmentPinOwner } from "../fragment-pins";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { logger } from "@vaultkeepr/logger";
import { isIpfsCid } from "@vaultkeepr/ipfs";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`ipfs-unpin:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const headers = corsHeaders(request);

  let body: {
    cids?: string[];
    walletAddress?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    signature?: string;
    message?: string;
  };

  try {
    const raw = await request.text();
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers });
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;
  const cids = body.cids;

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers });
  }

  if (!cids || !Array.isArray(cids) || cids.length === 0) {
    return NextResponse.json({ error: "cids array requis" }, { status: 400, headers });
  }
  if (cids.length > 20) {
    return NextResponse.json({ error: "Trop de CIDs en une requete" }, { status: 400, headers });
  }


  // A dated owner proof (action 'unpin', signed now) is checked by its own rule. A refused one is refused:
  // it never falls back to the delegation.
  const ownerSig = (body.signature || "").trim();
  const ownerMsg = (body.message || "").trim();
  const datedOwner = ownerSig && ownerMsg && isDatedMessage(ownerMsg)
    ? await checkDatedOwnerProof({ owner: walletAddress, signature: ownerSig, message: ownerMsg, allowed: OWNER_ACTIONS.unpin })
    : null;
  if (datedOwner && !datedOwner.ok) {
    return NextResponse.json({ error: "Preuve invalide" }, { status: 403, headers });
  }
  const viaOwnerProof = datedOwner?.ok === true;

  if (!viaOwnerProof && (!delegationSignature || !sessionId || expiryTimestamp <= 0)) {
    return NextResponse.json({ error: "Authentification requise (delegation)" }, { status: 403, headers });
  }

  if (!viaOwnerProof && Date.now() >= expiryTimestamp * 1000) {
    return NextResponse.json({ error: "Delegation expiree" }, { status: 403, headers });
  }

  const valid = viaOwnerProof ? true : await verifyAutosaveDelegationSignature(
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp
  );
  if (!valid) {
    return NextResponse.json({ error: "Delegation invalide" }, { status: 403, headers });
  }

  const nonOwned = cids.filter(
    (cid) =>
      typeof cid !== "string" ||
      (!walletOwnsCid(walletAddress, cid.trim()) && !isFragmentPinOwner(cid, walletAddress))
  );
  if (nonOwned.length > 0) {
    return NextResponse.json({ error: "Certains CIDs n'appartiennent pas à ce compte" }, { status: 403, headers });
  }


  for (const cid of cids) {
    if (typeof cid === "string" && isIpfsCid(cid)) {
      const validCid = cid.trim();
      unpinCid(validCid).catch((e) => logger.warn("[web] unpin cid (IPFS node) failed:", (e as Error)?.message));
      pinataUnpin(validCid).catch((e) => logger.warn("[web] unpin cid (Pinata) failed:", (e as Error)?.message));
    }
  }

  return NextResponse.json({ success: true, unpinned: cids.length }, { headers });
}