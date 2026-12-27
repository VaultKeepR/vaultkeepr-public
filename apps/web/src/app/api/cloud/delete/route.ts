








import { NextRequest, NextResponse } from "next/server";
import { deleteCloudFragments, isS3Cid } from "@/lib/s3Storage";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { verifyWalletAuth, extractWalletCredentials, cloudDeleteMessage } from "@/lib/walletAuth";
import { OWNER_ACTIONS, isDatedMessage } from "@/lib/ownerProof";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`cloud-delete:${ip}`, { max: 30, windowMs: 60_000 });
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
    authType?: string;
  };

  try {
    const raw = await request.text();
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "Body JSON invalide" },
      { status: 400, headers }
    );
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const cids = body.cids;

  if (!walletAddress) {
    return NextResponse.json(
      { error: "adresse de compte requise" },
      { status: 400, headers }
    );
  }

  if (!cids || !Array.isArray(cids) || cids.length === 0) {
    return NextResponse.json(
      { error: "cids array requis" },
      { status: 400, headers }
    );
  }

  if (cids.length > 50) {
    return NextResponse.json(
      { error: "Trop de CIDs en une requete (max 50)" },
      { status: 400, headers }
    );
  }

  const validCids = cids.filter((c): c is string => typeof c === "string" && c.trim().length > 0);
  const authInput = extractWalletCredentials(body);
  const authenticated = await verifyWalletAuth(authInput, OWNER_ACTIONS.cloudDelete);
  if (!authenticated) {
    return NextResponse.json(
      { error: "Authentification requise (delegation ou signature)" },
      { status: 403, headers }
    );
  }

  // A dated proof was checked above by its own rule; the exact legacy message applies to legacy messages only.
  if (authInput.walletSig && authInput.walletMsg && !authInput.delegationSignature && !isDatedMessage(authInput.walletMsg)) {
    const expectedMsg = cloudDeleteMessage(walletAddress, validCids);
    if (authInput.walletMsg !== expectedMsg) {
      return NextResponse.json({ error: "Message invalide" }, { status: 401, headers });
    }
  }


  const s3Cids = validCids.filter((c) => isS3Cid(c.trim()));

  const ipfsCids = validCids.filter((c) => !isS3Cid(c.trim()));

  try {
    if (s3Cids.length > 0) {
      await deleteCloudFragments(
        s3Cids.map((c) => c.trim()),
        walletAddress
      );
    }

    return NextResponse.json(
      {
        success: true,
        deleted: s3Cids.length,

        ipfsCids: ipfsCids.length > 0 ? ipfsCids : undefined
      },
      { headers }
    );
  } catch (e) {
    console.error("[cloud/delete] S3 delete failed:", e instanceof Error ? e.message : e);
    return NextResponse.json(
      { error: "Suppression S3 echouee" },
      { status: 500, headers }
    );
  }
}