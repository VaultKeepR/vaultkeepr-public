import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCorsHeaders } from "@/lib/cors";
import { getShareStore, persistShareStore, type ShareEntry } from "./store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// A 7 MB payload (the client's own limit) encrypts to ~14.7 million hex characters.
const MAX_BLOB_CHARS = 16 * 1024 * 1024;
const MAX_ENTRIES = 2000;
const MAX_VIEWS = 10_000;
// The client keeps "evergreen" shares for 100 years, so the cap has to sit above that.
const MAX_TTL_MS = 101 * 365 * 24 * 60 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const HEX_PATTERN = /^[0-9a-f]+$/i;
const HASH_PATTERN = /^[0-9a-f]{64}$/i;

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

function reject(error: string, status: number, request: NextRequest) {
  return NextResponse.json({ error }, { status, headers: corsHeaders(request) });
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`share-create:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    id: string;
    blob: string;
    expiresAt: number;
    maxViews: number;
    pinHash: string;
    deleteToken?: string;
  };
  try {
    body = await request.json();
  } catch {
    return reject("Invalid JSON", 400, request);
  }

  const { id, blob, expiresAt, maxViews, pinHash, deleteToken } = body;

  // Every value below is stored on the server, so it is bounded here instead of trusted:
  // without these limits one caller can fill the store with blobs that never expire.
  if (!id || typeof id !== "string" || !ID_PATTERN.test(id)) {
    return reject("id is required", 400, request);
  }
  if (!blob || typeof blob !== "string" || !HEX_PATTERN.test(blob)) {
    return reject("blob is required", 400, request);
  }
  if (blob.length > MAX_BLOB_CHARS) {
    return reject("blob too large", 413, request);
  }
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return reject("expiresAt is required", 400, request);
  }
  if (expiresAt > Date.now() + MAX_TTL_MS) {
    return reject("expiresAt too far in the future", 400, request);
  }
  if (typeof maxViews !== "number" || !Number.isInteger(maxViews) || maxViews < 0 || maxViews > MAX_VIEWS) {
    return reject("maxViews out of range", 400, request);
  }
  if (typeof pinHash !== "string" || !HASH_PATTERN.test(pinHash)) {
    return reject("pinHash is required", 400, request);
  }
  if (deleteToken !== undefined && (typeof deleteToken !== "string" || !HASH_PATTERN.test(deleteToken))) {
    return reject("deleteToken invalid", 400, request);
  }

  const store = getShareStore();

  // The id comes from the caller: overwriting an existing entry would swap another
  // person's file for this blob.
  if (store.has(id)) {
    return reject("id already used", 409, request);
  }
  if (store.size >= MAX_ENTRIES) {
    return reject("share store full", 507, request);
  }

  const entry: ShareEntry = {
    id,
    blob,
    expiresAt,
    maxViews,
    viewCount: 0,
    pinAttempts: 0,
    pinHash,
    ...(deleteToken ? { deleteToken } : {}),
    createdAt: Date.now()
  };

  store.set(id, entry);
  persistShareStore();

  return NextResponse.json({ id, expiresAt: entry.expiresAt }, { headers: corsHeaders(request) });
}
