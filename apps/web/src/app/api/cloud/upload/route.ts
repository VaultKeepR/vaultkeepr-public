









import { NextRequest, NextResponse } from "next/server";
import { uploadCloudFragment, computeContentId, cloudFragmentKey, getWalletCloudUsage } from "@/lib/s3Storage";
import { getCloudQuotaForTier } from "@vaultkeepr/premium";
import { getWalletTier } from "@/app/api/premium/checkPremium";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { checkWalletAccess, extractWalletCredentials, cloudUploadMessage } from "@/lib/walletAuth";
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
  const rl = await checkRateLimit(`cloud-upload:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const headers = corsHeaders(request);

  let body: {
    encryptedPayload?: string;
    walletAddress?: string;
  };

  try {

    const contentLength = parseInt(request.headers.get("content-length") || "0", 10);
    if (contentLength > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Payload trop volumineux (max 5MB)" },
        { status: 413, headers }
      );
    }
    const raw = await request.text();
    if (raw.length > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Payload trop volumineux (max 5MB)" },
        { status: 413, headers }
      );
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "Body JSON invalide" },
      { status: 400, headers }
    );
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const encryptedPayload = body.encryptedPayload;

  if (!walletAddress) {
    return NextResponse.json(
      { error: "adresse de compte requise" },
      { status: 400, headers }
    );
  }

  if (!encryptedPayload || typeof encryptedPayload !== "string") {
    return NextResponse.json(
      { error: "encryptedPayload requis" },
      { status: 400, headers }
    );
  }


  if (!/^[0-9a-fA-F]+$/.test(encryptedPayload)) {
    return NextResponse.json(
      { error: "encryptedPayload: format fragment hex invalide" },
      { status: 400, headers }
    );
  }

  const authInput = extractWalletCredentials(body);
  const authenticated = await checkWalletAccess(true, authInput, OWNER_ACTIONS.cloudUpload);
  if (!authenticated) {
    return NextResponse.json(
      { error: "Authentification requise (delegation ou signature)" },
      { status: 403, headers }
    );
  }

  // A dated proof was checked above by its own rule; the exact legacy message applies to legacy messages only.
  if (authInput.walletSig && authInput.walletMsg && !authInput.delegationSignature && !isDatedMessage(authInput.walletMsg)) {
    if (authInput.walletMsg !== cloudUploadMessage(walletAddress)) {
      return NextResponse.json({ error: "Message invalide" }, { status: 401, headers });
    }
  }

  try {
    const tier = getWalletTier(walletAddress);
    const quotaBytes = getCloudQuotaForTier(tier);
    const contentId = computeContentId(Buffer.from(encryptedPayload, "utf8"));
    const key = cloudFragmentKey(walletAddress, contentId);
    const usage = await getWalletCloudUsage(walletAddress);
    const existingBytes = usage.sizes.get(key) ?? 0;
    const incomingBytes = Buffer.byteLength(encryptedPayload, "utf8");
    const nextTotal = usage.totalBytes - existingBytes + incomingBytes;
    if (nextTotal > quotaBytes) {
      return NextResponse.json(
        {
          error: "Quota de stockage cloud atteint",
          code: "cloud_quota_exceeded",
          tier,
          limitBytes: quotaBytes,
          usedBytes: usage.totalBytes
        },
        { status: 413, headers }
      );
    }

    const cid = await uploadCloudFragment(encryptedPayload, walletAddress);
    return NextResponse.json({ cid, updatedAt: Date.now() }, { headers });
  } catch (e) {
    console.error("[cloud/upload] S3 upload failed:", e instanceof Error ? e.message : e);
    return NextResponse.json(
      { error: "Upload S3 echoue" },
      { status: 500, headers }
    );
  }
}