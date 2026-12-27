import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { getCloudShareStore, persistCloudShareStore, removeCloudShare } from "../store";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`cloud-share-meta:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const { id } = await params;
  const store = getCloudShareStore();
  const entry = store.get(id);

  if (!entry) {
    return NextResponse.json({ error: "Not found or expired" }, { status: 404, headers: corsHeaders(request) });
  }

  if (entry.expiresAt > 0 && entry.expiresAt <= Date.now()) {
    removeCloudShare(id);
    return NextResponse.json({ error: "Share expired" }, { status: 404, headers: corsHeaders(request) });
  }

  if (entry.maxViews > 0 && entry.viewCount >= entry.maxViews) {
    removeCloudShare(id);
    return NextResponse.json({ error: "View limit reached" }, { status: 410, headers: corsHeaders(request) });
  }

  return NextResponse.json({
    id: entry.id,
    requiresPin: !!entry.pinHash,
    expiresAt: entry.expiresAt,
    maxViews: entry.maxViews,
    viewCount: entry.viewCount,
    createdAt: entry.createdAt
  }, { headers: corsHeaders(request) });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`cloud-share-download:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: { pinHash?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders(request) });
  }

  const { id } = await params;
  const store = getCloudShareStore();
  const entry = store.get(id);

  if (!entry) {
    return NextResponse.json({ error: "Not found or expired" }, { status: 404, headers: corsHeaders(request) });
  }

  if (entry.expiresAt > 0 && entry.expiresAt <= Date.now()) {
    removeCloudShare(id);
    return NextResponse.json({ error: "Share expired" }, { status: 404, headers: corsHeaders(request) });
  }

  if (entry.pinHash) {
    const provided = (body.pinHash || "").trim();
    if (provided !== entry.pinHash) {
      entry.pinAttempts += 1;
      persistCloudShareStore();

      if (entry.pinAttempts >= 5) {
        removeCloudShare(id);
        return NextResponse.json({ error: "Too many failed attempts. Share has been permanently deleted." }, { status: 403, headers: corsHeaders(request) });
      }

      return NextResponse.json({ error: "Invalid PIN", attemptsLeft: 5 - entry.pinAttempts }, { status: 403, headers: corsHeaders(request) });
    }
  }

  entry.viewCount += 1;
  const blob = entry.blob;

  if (entry.maxViews > 0 && entry.viewCount >= entry.maxViews) {
    removeCloudShare(id);
  } else {
    persistCloudShareStore();
  }

  return NextResponse.json({ blob }, { headers: corsHeaders(request) });
}
