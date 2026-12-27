import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { getCloudShareStore, persistCloudShareStore, type CloudShareEntry } from "./store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`cloud-share-create:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    id: string;
    blob: string;
    expiresAt: number;
    maxViews: number;
    pinHash: string;
    isPublic: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders(request) });
  }

  const { id, blob, expiresAt, maxViews, pinHash, isPublic } = body;

  if (!id || typeof id !== "string" || id.length > 128) {
    return NextResponse.json({ error: "id is required" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!blob || typeof blob !== "string") {
    return NextResponse.json({ error: "blob is required" }, { status: 400, headers: corsHeaders(request) });
  }
  if (blob.length > 16_000_000) {
    return NextResponse.json({ error: "blob too large (max 16M chars)" }, { status: 413, headers: corsHeaders(request) });
  }
  if (typeof pinHash === "string" && pinHash.length > 256) {
    return NextResponse.json({ error: "pinHash too long" }, { status: 400, headers: corsHeaders(request) });
  }

  const store = getCloudShareStore();
  if (store.has(id)) {
    return NextResponse.json({ error: "id already exists" }, { status: 409, headers: corsHeaders(request) });
  }
  if (store.size >= 5000) {
    return NextResponse.json({ error: "share store capacity reached" }, { status: 507, headers: corsHeaders(request) });
  }
  const entry: CloudShareEntry = {
    id,
    blob,
    expiresAt: typeof expiresAt === "number" ? expiresAt : 0,
    maxViews: typeof maxViews === "number" ? Math.min(10000, Math.max(0, maxViews)) : 0,
    viewCount: 0,
    pinAttempts: 0,
    pinHash: pinHash || "",
    isPublic: !!isPublic,
    createdAt: Date.now()
  };

  store.set(id, entry);
  persistCloudShareStore();

  return NextResponse.json({
    id,
    expiresAt: entry.expiresAt,
    url: `https://cloud.vaultkeepr.xyz/s/${id}`
  }, { headers: corsHeaders(request) });
}