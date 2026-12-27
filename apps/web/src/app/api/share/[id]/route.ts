import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { constantTimeEqual } from "@/lib/constantTimeEqual";
import { getShareStore, persistShareStore, removeShare } from "../store";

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
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;
  const store = getShareStore();
  const entry = store.get(id);

  if (!entry) {
    return NextResponse.json({ error: "Not found or expired" }, { status: 404, headers: corsHeaders(request) });
  }


  if (entry.expiresAt > 0 && entry.expiresAt <= Date.now()) {
    removeShare(id);
    return NextResponse.json({ error: "Share expired" }, { status: 404, headers: corsHeaders(request) });
  }

  return NextResponse.json({
    id: entry.id,
    expiresAt: entry.expiresAt,
    maxViews: entry.maxViews,
    viewCount: entry.viewCount,
    createdAt: entry.createdAt
  }, { headers: corsHeaders(request) });
}


export async function POST(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;


  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`share-download:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {pinHash: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders(request) });
  }

  const { pinHash } = body;
  if (!pinHash || typeof pinHash !== "string") {
    return NextResponse.json({ error: "pinHash is required" }, { status: 400, headers: corsHeaders(request) });
  }

  const store = getShareStore();
  const entry = store.get(id);

  if (!entry) {
    return NextResponse.json({ error: "Not found or expired" }, { status: 404, headers: corsHeaders(request) });
  }


  if (entry.expiresAt > 0 && entry.expiresAt <= Date.now()) {
    removeShare(id);
    return NextResponse.json({ error: "Share expired" }, { status: 404, headers: corsHeaders(request) });
  }


  if (entry.pinHash !== pinHash) {
    // Counted in memory: rewriting the whole store file on every wrong PIN made the
    // cost grow with the number of shares, which is also the size of the attack.
    entry.pinAttempts += 1;


    if (entry.pinAttempts >= 5) {
      removeShare(id);
      return NextResponse.json({ error: "Too many failed attempts. Share has been permanently deleted." }, { status: 403, headers: corsHeaders(request) });
    }

    return NextResponse.json({ error: "Invalid PIN", attemptsLeft: 5 - entry.pinAttempts }, { status: 403, headers: corsHeaders(request) });
  }


  entry.viewCount += 1;
  const blob = entry.blob;


  if (entry.maxViews > 0 && entry.viewCount >= entry.maxViews) {

    removeShare(id);
  } else {
    persistShareStore();
  }

  return NextResponse.json({ blob }, { headers: corsHeaders(request) });
}

export async function DELETE(
request: NextRequest,
{ params }: {params: Promise<{id: string;}>;})
{
  const { id } = await params;

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`share-delete:${ip}`, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const entry = getShareStore().get(id);

  // The link carries the id, so any recipient could delete the share for everyone else.
  // The creator proves itself with the token it got at creation and kept out of the URL.
  // Shares created before that token existed have none and stay deletable by id.
  if (entry?.deleteToken) {
    const provided = request.headers.get("x-delete-token") ?? "";
    if (!constantTimeEqual(provided, entry.deleteToken)) {
      return NextResponse.json({ error: "Delete token required" }, { status: 403, headers: corsHeaders(request) });
    }
  }

  removeShare(id);
  return NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
}