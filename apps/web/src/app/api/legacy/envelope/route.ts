import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { checkDatedOwnerProof, OWNER_ACTIONS } from "@/lib/ownerProof";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { envelopeCidFor, isEnvelopeCid, parseEnvelopeBundle } from "./bundle";
import { hashLegacyLatestKey, isLegacyLatestKey } from "@vaultkeepr/legacy";
import { beneficiaryForLookupKeyHash, getEnvelope, putEnvelope } from "./store";
import { isClaimedBy, readLegacyClaimState } from "@/lib/legacyClaimGate";
import { hasLegacyPremium, LEGACY_PREMIUM_REQUIRED_ERROR } from "@/lib/legacyPremium";
import { logger } from "@vaultkeepr/logger";

export const dynamic = "force-dynamic";

function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Stores one encrypted legacy envelope and returns the identifier the owner registers on-chain. The bundle is a
 * public ciphertext: it is addressed by the hash of its own bytes, so the pointer on-chain can be checked by anyone.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-envelope-post:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    owner?: string;
    walletAddress?: string;
    signature?: string;
    message?: string;
    bundle?: string;
    bundleHash?: string;
    latestKeys?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers: corsHeaders(request) });
  }

  const owner = normalizeAndValidateAddress(body.owner || "");
  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const signature = (body.signature || "").trim();
  const message = (body.message || "").trim();
  const bundle = typeof body.bundle === "string" ? body.bundle : "";

  if (!owner || !walletAddress) {
    return NextResponse.json({ error: "owner et walletAddress requis" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!bundle) {
    return NextResponse.json({ error: "bundle requis" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!signature || !message) {
    return NextResponse.json({ error: "preuve requise" }, { status: 403, headers: corsHeaders(request) });
  }

  const proof = await checkDatedOwnerProof({
    owner: walletAddress,
    signature,
    message,
    allowed: OWNER_ACTIONS.legacyEnvelope,
  });
  if (!proof.ok) {
    return NextResponse.json({ error: "preuve invalide" }, { status: 403, headers: corsHeaders(request) });
  }
  if (!hasLegacyPremium(walletAddress, owner)) {
    return NextResponse.json(
      { error: LEGACY_PREMIUM_REQUIRED_ERROR },
      { status: 403, headers: corsHeaders(request) },
    );
  }

  const cid = envelopeCidFor(bundle);
  if (body.bundleHash && body.bundleHash.trim().toLowerCase() !== cid) {
    return NextResponse.json({ error: "bundleHash ne correspond pas" }, { status: 400, headers: corsHeaders(request) });
  }

  const parsed = parseEnvelopeBundle(bundle, owner);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400, headers: corsHeaders(request) });
  }

  let lookupKeyHashes: string[] | undefined;
  let lookupKeyBeneficiaries: Record<string, string> | undefined;
  if (body.latestKeys !== undefined) {
    const keys = body.latestKeys;
    if (
      !Array.isArray(keys) ||
      keys.length !== parsed.beneficiaryAddresses.length ||
      !keys.every((key) => typeof key === "string" && isLegacyLatestKey(key)) ||
      new Set(keys).size !== keys.length
    ) {
      return NextResponse.json({ error: "latestKeys invalides" }, { status: 400, headers: corsHeaders(request) });
    }
    lookupKeyHashes = (keys as string[]).map((key) => hashLegacyLatestKey(key));
    lookupKeyBeneficiaries = Object.fromEntries(
      lookupKeyHashes.map((hash, index) => [hash, parsed.beneficiaryAddresses[index].toLowerCase()]),
    );
  }

  try {
    putEnvelope(cid, {
      owner: parsed.owner,
      createdAt: Date.now(),
      bundle,
      signer: walletAddress.toLowerCase(),
      ...(lookupKeyHashes ? { lookupKeyHashes, lookupKeyBeneficiaries } : {}),
    });
  } catch {
    logger.warn(`[legacy/envelope] stockage en echec ${cid}`);
    return NextResponse.json(
      { error: "legacyErrorEnvelopeUpload" },
      { status: 503, headers: corsHeaders(request) },
    );
  }
  logger.debug(`[legacy/envelope] enveloppe stockee ${cid} pour ${owner}`);

  return NextResponse.json(
    { cid, beneficiaryCount: parsed.beneficiaryAddresses.length },
    { headers: corsHeaders(request) },
  );
}

/** Reads a stored envelope by its identifier. Content-addressed, so the answer can be cached forever. */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-envelope-get:${ip}`, { max: 60, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const cid = (request.nextUrl.searchParams.get("cid") || "").trim();
  if (!isEnvelopeCid(cid)) {
    return NextResponse.json({ error: "cid invalide" }, { status: 400, headers: corsHeaders(request) });
  }
  const entry = getEnvelope(cid);
  if (!entry) {
    return NextResponse.json({ error: "enveloppe introuvable" }, { status: 404, headers: corsHeaders(request) });
  }
  const owner = (request.nextUrl.searchParams.get("owner") || "").trim().toLowerCase();
  if (owner && !isAddress(owner)) {
    return NextResponse.json({ error: "owner invalide" }, { status: 400, headers: corsHeaders(request) });
  }

  // The bundle decrypts the vault with the heir's link, so it is released only after the contract recorded a
  // claim for that beneficiary. The key is the one-way pointer key derived from the claim secret (never the
  // secret itself). An envelope without lookup keys is not tied to any beneficiary: fail closed before the claim
  // check, without reading the chain or returning the bundle, and tell the owner to arm the legacy again.
  const hasLookupKeys = Array.isArray(entry.lookupKeyHashes) && entry.lookupKeyHashes.length > 0;
  if (!hasLookupKeys) {
    return NextResponse.json(
      {
        error: "legacyErrorEnvelopeRearm",
        message:
          "This legacy envelope is not linked to a beneficiary. The owner must arm inheritance again. / " +
          "Cette enveloppe d'héritage n'est pas liée à un bénéficiaire. Le propriétaire doit armer l'héritage à nouveau.",
      },
      { status: 403, headers: corsHeaders(request) },
    );
  }
  const key = (request.headers.get("x-legacy-key") || request.nextUrl.searchParams.get("key") || "")
    .trim()
    .toLowerCase();
  if (!isLegacyLatestKey(key)) {
    return NextResponse.json({ error: "reclamation requise" }, { status: 403, headers: corsHeaders(request) });
  }
  const beneficiary = beneficiaryForLookupKeyHash(entry, hashLegacyLatestKey(key));
  if (!beneficiary) {
    return NextResponse.json({ error: "reclamation requise" }, { status: 403, headers: corsHeaders(request) });
  }

  const claimState = await readLegacyClaimState(entry.owner);
  if (!claimState) {
    return NextResponse.json({ error: "verification on-chain impossible" }, { status: 503, headers: corsHeaders(request) });
  }
  if (!isClaimedBy(claimState, beneficiary)) {
    return NextResponse.json({ error: "reclamation requise" }, { status: 403, headers: corsHeaders(request) });
  }

  return NextResponse.json(
    { cid, owner: entry.owner, createdAt: entry.createdAt, bundle: entry.bundle },
    {
      headers: {
        ...corsHeaders(request),
        "Cache-Control": "no-store",
      },
    },
  );
}
