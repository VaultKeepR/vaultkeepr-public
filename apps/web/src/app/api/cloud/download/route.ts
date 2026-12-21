





import { NextRequest, NextResponse } from "next/server";
import { downloadCloudFragment, isS3Cid } from "@/lib/s3Storage";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`cloud-download:${ip}`, { max: 60, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const headers = corsHeaders(request);
  const cid = request.nextUrl.searchParams.get("cid")?.trim();
  const wallet = request.nextUrl.searchParams.get("wallet")?.trim();

  if (!cid) {
    return NextResponse.json({ error: "cid requis" }, { status: 400, headers });
  }


  const walletAddress = wallet ? normalizeAndValidateAddress(wallet) : "";
  if (wallet && !walletAddress) {
    return NextResponse.json({ error: "adresse de compte invalide" }, { status: 400, headers });
  }

  if (!isS3Cid(cid)) {
    return NextResponse.json(
      { error: "CID non-S3, utiliser la gateway IPFS" },
      { status: 400, headers }
    );
  }

  try {
    const content = await downloadCloudFragment(cid, walletAddress);
    return new NextResponse(content, {
      headers: {
        ...headers,
        "Content-Type": "application/octet-stream",

        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch (e) {
    console.warn("[cloud/download] S3 fetch failed:", cid.slice(0, 20), e instanceof Error ? e.message : e);
    return NextResponse.json(
      { error: "Fragment introuvable" },
      { status: 404, headers }
    );
  }
}