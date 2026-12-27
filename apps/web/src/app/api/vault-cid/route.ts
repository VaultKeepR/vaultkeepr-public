import { isOwnedSmartAccount } from "@/lib/walletNamespace";
import type { WalletNamespace } from "@/app/api/vault-cid/store";
import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { OWNER_ACTIONS, checkDatedCidUpdate, checkDatedOwnerProof, isDatedMessage } from "@/lib/ownerProof";
import { verifyDelegationForAuth, verifyLegacyMessageSafe } from "@/lib/walletAuth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import {
  isPasskeyFormatSignature,
  verifyPasskeySignatureIf,
  verifyPasskeyEcdsaIf } from
"@/lib/passkeyAuth";
import { persistCidStore, clearCidForWallet, getCidForWallet, getPointerMeta, setCidForWallet, pointerMoved, pointerMovedTo } from "./store";
import { legacyWriteDecision } from "@/lib/walletMove";
import { unpinCid } from "../ipfs/unpin";
import { pinataUnpin } from "../ipfs/pinata";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { logger } from "@vaultkeepr/logger";
import { minReaderVersionFor } from "@vaultkeepr/core";
import { logPointerDowngradeAttempt } from "@/lib/vault-web/pointerTelemetry";
import { recordLegacyLatestForWallet } from "@/app/api/legacy/latest/relay";

const publicClient = createPublicClient({
  chain: base,
  transport: http()
});

export const dynamic = "force-dynamic";
export const revalidate = 0;



function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}



const CID_SIGN_PREFIX = "VaultKeepR CID Update:";

/**
 * The payload version a writer says it publishes (`null` when an older build says nothing).
 * Bounded to the versions this server knows: anything else is a malformed request, not a downgrade.
 */
const MAX_KNOWN_PAYLOAD_VERSION = 5;
const CLIENT_VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/;

function readAnnouncedPayloadVersion(value: unknown): number | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_KNOWN_PAYLOAD_VERSION) {
    return "invalid";
  }
  return value;
}

function readAnnouncedClientVersion(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !CLIENT_VERSION_RE.test(value.trim())) return "invalid";
  return value.trim();
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function GET(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`vault-cid-get:${ip}`, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const walletAddress = request.nextUrl.searchParams.get("wallet");
  const normalized = normalizeAndValidateAddress(walletAddress || "");
  if (!normalized) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers: corsHeaders(request) });
  }

  const headers = corsHeaders(request);





  const delegationSignature = request.nextUrl.searchParams.get("delegationSignature") || "";
  const sessionId = request.nextUrl.searchParams.get("sessionId") || "";
  const expiryTimestamp = parseInt(request.nextUrl.searchParams.get("expiryTimestamp") || "0", 10);
  const signature = request.nextUrl.searchParams.get("signature") || "";
  const message = request.nextUrl.searchParams.get("message") || "";
  const authType = request.nextUrl.searchParams.get("authType") || "";
  const expectedCid = request.nextUrl.searchParams.get("expectedCid") || "";

  const delegationCandidate = Boolean(delegationSignature && sessionId && expiryTimestamp);
  const delegation = await verifyDelegationForAuth(
    delegationCandidate,
    normalized,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    { authType: authType || undefined }
  );
  let authenticated = delegation.ok;

  let namespace: WalletNamespace = "legacy";
  const saOwned = delegationCandidate && !authenticated
    ? await isOwnedSmartAccount({ wallet: normalized, delegationSignature, sessionId, expiryTimestamp, authType: authType || undefined })
    : false;
  if (saOwned) {
    authenticated = true;
    namespace = "sa";
  }

  // A dated owner proof is checked by its own rule; a refused one never reaches the legacy rule below.
  const datedCandidate = !authenticated && Boolean(signature && message && isDatedMessage(message));
  const datedRead = await checkDatedOwnerProof({
    owner: normalized,
    signature: datedCandidate ? signature : "",
    message: datedCandidate ? message : "",
    allowed: OWNER_ACTIONS.read
  });
  let datedReadRefused = false;
  if (!authenticated && datedCandidate) {
    if (datedRead.ok) authenticated = true; else datedReadRefused = true;
  }
  const signatureCandidate = !authenticated && !datedReadRefused && Boolean(signature && message);
  const passkeyFormat = isPasskeyFormatSignature(signature);
  const passkeyLegacyOk = verifyPasskeySignatureIf(
    signatureCandidate && passkeyFormat,
    normalized.toLowerCase(),
    signature
  );
  const passkeyEcdsaResult = await verifyPasskeyEcdsaIf(
    signatureCandidate && !passkeyFormat && authType === "passkey-ecdsa",
    normalized.toLowerCase(),
    signature,
    message,
    {
      serverStoredCidForSynthetic: getCidForWallet(normalized)?.cid ?? null,
      clientExpectedCid: expectedCid || undefined
    }
  );
  const legacyOk = await verifyLegacyMessageSafe(
    signatureCandidate && !passkeyFormat && authType !== "passkey-ecdsa",
    normalized,
    message,
    signature
  );
  if (signatureCandidate) {
    if (passkeyFormat) authenticated = passkeyLegacyOk;
    else if (authType === "passkey-ecdsa") authenticated = passkeyEcdsaResult.ok;
    else authenticated = legacyOk;
  }




  if (!authenticated) {
    return NextResponse.json(
      { error: "auth required — pass delegationSignature or account signature" },
      { status: 401, headers }
    );
  }

  const entry = getCidForWallet(normalized, namespace);
  const moved = namespace === "legacy" ? pointerMoved(normalized, "legacy") : undefined;
  const movedTo = moved ? pointerMovedTo(normalized, "legacy") : undefined;
  const meta = getPointerMeta(normalized, namespace);
  return NextResponse.json(
    {
      cid: entry?.cid ?? null,
      updatedAt: entry?.updatedAt ?? null,
      payloadVersion: meta.payloadVersion,
      minReaderVersion: meta.minReaderVersion,
      ...(meta.clientVersion ? { clientVersion: meta.clientVersion } : {}),
      ...(moved ? { moved, ...(movedTo ? { movedTo } : {}) } : {})
    },
    { headers }
  );
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`vault-cid-post:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    walletAddress?: string;
    cid?: string;
    signature?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    authType?: string;
    expectedCid?: string;
    message?: string;
    /** Announced by the writer: informational, and the basis of the downgrade check. */
    clientVersion?: string;
    payloadVersion?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers: corsHeaders(request) });
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const cid = (body.cid || "").trim();
  const signature = (body.signature || "").trim();
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;
  const announcedPayloadVersion = readAnnouncedPayloadVersion(body.payloadVersion);
  const announcedClientVersion = readAnnouncedClientVersion(body.clientVersion);

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!cid) {
    return NextResponse.json({ error: "cid requis" }, { status: 400, headers: corsHeaders(request) });
  }
  if (announcedPayloadVersion === "invalid") {
    return NextResponse.json({ error: "payloadVersion invalide" }, { status: 400, headers: corsHeaders(request) });
  }
  if (announcedClientVersion === "invalid") {
    return NextResponse.json({ error: "clientVersion invalide" }, { status: 400, headers: corsHeaders(request) });
  }

  let valid = false;
  let namespace: WalletNamespace = "legacy";

  // A dated pointer update binds the CID and the time. A refused one never reaches the legacy check below.
  const claimed = (body.message || "").trim();
  const datedUpdateCandidate = Boolean(signature && claimed && isDatedMessage(claimed));
  const datedUpdate = await checkDatedCidUpdate({
    owner: walletAddress,
    cid,
    signature: datedUpdateCandidate ? signature : "",
    message: datedUpdateCandidate ? claimed : ""
  });
  if (datedUpdateCandidate && !datedUpdate.ok) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 403, headers: corsHeaders(request) });
  }

  const legacyMessage = `${CID_SIGN_PREFIX}${cid}`;
  const signaturePath = !datedUpdate.ok && !datedUpdateCandidate && Boolean(signature);
  const passkeyFormat = isPasskeyFormatSignature(signature);
  const passkeyLegacyOk = verifyPasskeySignatureIf(
    signaturePath && passkeyFormat,
    walletAddress.toLowerCase(),
    signature
  );
  const passkeyEcdsaResult = await verifyPasskeyEcdsaIf(
    signaturePath && !passkeyFormat && body.authType === "passkey-ecdsa",
    walletAddress.toLowerCase(),
    signature,
    legacyMessage,
    {
      serverStoredCidForSynthetic: getCidForWallet(walletAddress)?.cid ?? null,
      clientExpectedCid: (body.expectedCid || "").trim() || undefined,
      cidAtBinding: cid
    }
  );
  if (signaturePath && body.authType === "passkey-ecdsa" && !passkeyEcdsaResult.ok) {
    console.warn("[vault-cid POST] passkey-ecdsa rejected");
  }
  const legacyOk = await verifyLegacyMessageSafe(
    signaturePath && !passkeyFormat && body.authType !== "passkey-ecdsa",
    walletAddress,
    legacyMessage,
    signature
  );

  const delegationCandidate = Boolean(delegationSignature && sessionId && expiryTimestamp > 0);
  const useDelegation = !datedUpdate.ok && !datedUpdateCandidate && !signature && delegationCandidate;
  const delegation = await verifyDelegationForAuth(
    useDelegation,
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    { authType: body.authType || undefined }
  );
  const saOwned = useDelegation && !delegation.ok
    ? await isOwnedSmartAccount({
        wallet: walletAddress,
        delegationSignature,
        sessionId,
        expiryTimestamp,
        authType: body.authType || undefined
      })
    : false;

  if (datedUpdate.ok) {
    valid = true;
  } else if (datedUpdateCandidate) {
    valid = false;
  } else if (signature) {
    if (passkeyFormat) valid = passkeyLegacyOk;
    else if (body.authType === "passkey-ecdsa") valid = passkeyEcdsaResult.ok;
    else valid = legacyOk;
  } else if (useDelegation) {
    if (delegation.expired) {
      return NextResponse.json({ error: "Délégation expirée" }, { status: 403, headers: corsHeaders(request) });
    }
    if (delegation.ok) valid = true;
    else if (saOwned) {
      valid = true;
      namespace = "sa";
    }
  } else {
    return NextResponse.json({ error: "signature ou délégation requise" }, { status: 400, headers: corsHeaders(request) });
  }

  if (!valid) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 403, headers: corsHeaders(request) });
  }

  if (namespace === "legacy") {
    const refusal = legacyWriteDecision(pointerMoved(walletAddress, "legacy"));
    if (!refusal.ok) return NextResponse.json({ error: refusal.error, moved: refusal.moved }, { status: refusal.status, headers: corsHeaders(request) });
  }
  // Refuse a write that would pull the pointer back to an older payload version.
  // Journalised first: the 409 is the signal, but the log is the record we keep.
  const pointerMeta = getPointerMeta(walletAddress, namespace);
  if (
    announcedPayloadVersion !== null &&
    pointerMeta.payloadVersion !== null &&
    announcedPayloadVersion < pointerMeta.payloadVersion
  ) {
    logPointerDowngradeAttempt({
      wallet: walletAddress,
      announcedPayloadVersion,
      announcedClientVersion,
      storedPayloadVersion: pointerMeta.payloadVersion,
      storedMinReaderVersion: pointerMeta.minReaderVersion
    });
    return NextResponse.json(
      {
        error: "downgrade-attempt",
        announced: { payloadVersion: announcedPayloadVersion, clientVersion: announcedClientVersion },
        stored: { payloadVersion: pointerMeta.payloadVersion, minReaderVersion: pointerMeta.minReaderVersion }
      },
      { status: 409, headers: corsHeaders(request) }
    );
  }

  const previous = getCidForWallet(walletAddress, namespace)?.cid;
  const updatedAt = Date.now();

  setCidForWallet(walletAddress, cid, updatedAt, namespace, {
    clientVersion: announcedClientVersion,
    payloadVersion: announcedPayloadVersion,
    minReaderVersion: announcedPayloadVersion === null ? null : minReaderVersionFor(announcedPayloadVersion)
  });
  persistCidStore();
  recordLegacyLatestForWallet(walletAddress, cid, updatedAt);

  if (previous && previous !== cid) {
    unpinCid(previous).catch((e) => logger.warn("[web] unpin previous cid (IPFS node) failed:", (e as Error)?.message));
    pinataUnpin(previous).catch((e) => logger.warn("[web] unpin previous cid (Pinata) failed:", (e as Error)?.message));
  }

  return NextResponse.json(
    {
      cid,
      updatedAt,
      payloadVersion: announcedPayloadVersion,
      minReaderVersion: announcedPayloadVersion === null ? pointerMeta.minReaderVersion : minReaderVersionFor(announcedPayloadVersion)
    },
    { headers: corsHeaders(request) }
  );
}

export async function DELETE(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`vault-cid-del:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {walletAddress?: string;signature?: string;};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers: corsHeaders(request) });
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const signature = (body.signature || "").trim();

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!signature) {
    return NextResponse.json({ error: "signature requise" }, { status: 403, headers: corsHeaders(request) });
  }


  const message = `VaultKeepR Delete CID:${walletAddress}`;
  let valid = false;
  try {
    valid = await publicClient.verifyMessage({
      address: walletAddress as `0x${string}`,
      message,
      signature: signature as `0x${string}`
    });
  } catch {
    valid = false;
  }
  if (!valid) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 403, headers: corsHeaders(request) });
  }

  clearCidForWallet(walletAddress);
  return NextResponse.json({ ok: true }, { headers: corsHeaders(request) });
}