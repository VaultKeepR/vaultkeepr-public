import { isOwnedSmartAccount } from "@/lib/walletNamespace";
import type { WalletNamespace } from "@/app/api/vault-cid/store";





import { NextRequest, NextResponse } from "next/server";
import FormData from "form-data";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCidStore, persistCidStore, getCidForWallet, setCidForWallet, pointerMoved } from "@/app/api/vault-cid/store";
import { legacyWriteDecision } from "@/lib/walletMove";
import { recordFragmentPin, isFragmentPinOwner, countDocumentPinsForWallet } from "../fragment-pins";
import { getMaxSecureDocumentsForTier } from "@vaultkeepr/premium";
import { getWalletTier } from "@/app/api/premium/checkPremium";
import { checkWalletAccess, extractWalletCredentials, verifyDelegationForAuth, verifyLegacyMessageSafe } from "@/lib/walletAuth";
import { OWNER_ACTIONS, checkDatedOwnerProof, isDatedMessage } from "@/lib/ownerProof";
import { verifyPasskeyEcdsaIf } from "@/lib/passkeyAuth";
import { unpinCid } from "../unpin";
import { pinataPinByHash, pinataUnpin } from "../pinata";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { uploadVaultBackup } from "@/lib/s3Storage";
import { uploadWritesPointer } from "@/lib/uploadPointerMode";
import { logger } from "@vaultkeepr/logger";
import { recordLegacyLatestForWallet } from "@/app/api/legacy/latest/relay";




function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}




async function addToIpfsNode(content: string): Promise<string> {
  const apiUrl = process.env.IPFS_API_URL || "http://127.0.0.1:5001";
  const form = new FormData();
  form.append("file", Buffer.from(content, "utf8"), { filename: "vault.json" });
  const headers = form.getHeaders();

  const body = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    form.on("data", (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    form.on("end", () => resolve(Buffer.concat(chunks)));
    form.on("error", reject);
    form.resume();
  });

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("IPFS add timed out"));
    }, 30_000);
  });
  let res: Response;
  try {
    res = await Promise.race([
      fetch(`${apiUrl}/api/v0/add?pin=true`, {
        method: "POST",
        body: new Uint8Array(body),
        headers,
        signal: controller.signal
      }),
      timeout
    ]);
  } finally {
    clearTimeout(timer!);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`IPFS add failed: ${res.status} ${text}`);
  }

  const result = (await res.json()) as {Hash?: string;};
  const cid = result?.Hash?.trim();
  if (!cid) throw new Error("IPFS add: pas de CID retourne");
  return cid;
}

type UploadBody = {
  encryptedPayload?: string;
  walletAddress?: string;
  delegationSignature?: string;
  sessionId?: string;
  expiryTimestamp?: number;
  signature?: string;
  message?: string;
  isDocumentFragment?: boolean;
  isCloudFragment?: boolean;
  pointerWrite?: boolean;
  authType?: string;
};

async function readUploadBody(
  request: NextRequest,
  headers: Record<string, string>
): Promise<{ ok: true; body: UploadBody } | { ok: false; response: NextResponse }> {
  try {
    const contentLength = parseInt(request.headers.get("content-length") || "0", 10);
    if (contentLength > 5 * 1024 * 1024) {
      return { ok: false, response: NextResponse.json({ error: "Payload trop volumineux (max 5MB)" }, { status: 413, headers }) };
    }
    const raw = await request.text();
    if (raw.length > 5 * 1024 * 1024) {
      return { ok: false, response: NextResponse.json({ error: "Payload trop volumineux (max 5MB)" }, { status: 413, headers }) };
    }
    return { ok: true, body: JSON.parse(raw) as UploadBody };
  } catch {
    return { ok: false, response: NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers }) };
  }
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`ipfs-upload:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const headers = corsHeaders(request);

  const parsedBody = await readUploadBody(request, headers);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.body;

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const encryptedPayload = body.encryptedPayload;
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;
  const walletSig = (body.signature || "").trim();
  const walletMsg = (body.message || "").trim();

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers });
  }

  if (!encryptedPayload || typeof encryptedPayload !== "string") {
    return NextResponse.json({ error: "encryptedPayload requis" }, { status: 400, headers });
  }




  const isFragment = !!(body.isDocumentFragment || body.isCloudFragment);
  const writePointer = uploadWritesPointer(body);

  if (!isFragment) {
    try {
      const parsed = JSON.parse(encryptedPayload) as Record<string, unknown>;
      const isString = (v: unknown, minLen: number): boolean =>
      typeof v === "string" && v.length >= minLen && /^[0-9a-fA-F]+$/.test(v);

      if (
      !isString(parsed.ciphertext, 64) ||
      !isString(parsed.nonce, 48) ||
      !isString(parsed.salt, 32) ||
      typeof parsed.version !== "number" ||
      parsed.version as number < 3)
      {
        return NextResponse.json(
          { error: "encryptedPayload: format de coffre chiffre invalide" },
          { status: 400, headers }
        );
      }
    } catch {
      console.error("[ipfs/upload] encryptedPayload JSON parse failed");
      return NextResponse.json(
        { error: `encryptedPayload: JSON invalide. Starts with: ${typeof encryptedPayload === 'string' ? encryptedPayload.substring(0, 20) : 'not a string'}` },
        { status: 400, headers }
      );
    }
  } else {

    if (!/^[0-9a-fA-F]+$/.test(encryptedPayload)) {
      return NextResponse.json(
        { error: "encryptedPayload: format fragment hex invalide" },
        { status: 400, headers }
      );
    }
  }


  let namespace: WalletNamespace = "legacy";
  const vaultAuthEnabled = !isFragment;
  const delegationCandidate = vaultAuthEnabled && Boolean(delegationSignature && sessionId && expiryTimestamp > 0);
  const delegation = await verifyDelegationForAuth(
    delegationCandidate,
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    { authType: body.authType || undefined }
  );
  const delegationExpired = delegationCandidate && delegation.expired;
  let authenticated = vaultAuthEnabled && delegation.ok;
  if (vaultAuthEnabled && delegation.crashed) {
    console.error("[ipfs/upload] verifyDelegation CRASHED");
  }

  const saOwned = vaultAuthEnabled && delegationCandidate && !authenticated && !delegationExpired
    ? await isOwnedSmartAccount({
        wallet: walletAddress,
        delegationSignature,
        sessionId,
        expiryTimestamp,
        authType: body.authType || undefined
      })
    : false;
  if (saOwned) {
    authenticated = true;
    namespace = "sa";
  }

  // A dated owner proof is checked by its own rule; a refused one never reaches the legacy rule below.
  const datedCandidate = vaultAuthEnabled && !delegationExpired && Boolean(walletSig && walletMsg && isDatedMessage(walletMsg));
  const datedMain = await checkDatedOwnerProof({
    owner: walletAddress,
    signature: datedCandidate ? walletSig : "",
    message: datedCandidate ? walletMsg : "",
    allowed: OWNER_ACTIONS.upload
  });
  if (vaultAuthEnabled && !delegationExpired && datedMain.ok) authenticated = true;

  const signatureCandidate =
    vaultAuthEnabled &&
    !delegationExpired &&
    !authenticated &&
    !datedCandidate &&
    Boolean(walletSig && walletMsg);
  const { getCidStore } = await import("@/app/api/vault-cid/store");
  const passkeyResult = await verifyPasskeyEcdsaIf(
    signatureCandidate && body.authType === "passkey-ecdsa",
    walletAddress.toLowerCase(),
    walletSig,
    walletMsg,
    {
      serverStoredCidForSynthetic: getCidStore().get(walletAddress)?.cid ?? null
    }
  );
  const legacyOk = await verifyLegacyMessageSafe(
    signatureCandidate && body.authType !== "passkey-ecdsa",
    walletAddress,
    walletMsg,
    walletSig
  );
  const fragmentAuth = await checkWalletAccess(isFragment, extractWalletCredentials(body), OWNER_ACTIONS.upload);

  if (delegationExpired) {
    console.warn("[ipfs/upload] delegation expired");
    return NextResponse.json({ error: "Delegation expiree" }, { status: 403, headers });
  }
  if (!isFragment) {
    if (!authenticated && signatureCandidate) {
      if (body.authType === "passkey-ecdsa") authenticated = passkeyResult.ok;
      else authenticated = legacyOk;
    }
    if (!authenticated) {
      console.warn("[ipfs/upload] auth FAILED");
      return NextResponse.json({ error: "Delegation invalide" }, { status: 403, headers });
    }
  } else if (!fragmentAuth) {
    return NextResponse.json({ error: "Authentification requise (delegation ou signature)" }, { status: 403, headers });
  }
  let cid: string;
  try {
    cid = await addToIpfsNode(encryptedPayload);
  } catch (e) {
    return NextResponse.json(
      { error: "Upload IPFS echoue" },
      { status: 500, headers }
    );
  }


  if (!isFragment) {
    let updatedAt: number | null = null;
    if (writePointer) {
      if (namespace === "legacy") {
        const refusal = legacyWriteDecision(pointerMoved(walletAddress, "legacy"));
        if (!refusal.ok) return NextResponse.json({ error: refusal.error, moved: refusal.moved }, { status: refusal.status, headers: corsHeaders(request) });
      }
      const previous = getCidForWallet(walletAddress, namespace)?.cid ?? null;
      updatedAt = Date.now();
      setCidForWallet(walletAddress, cid, updatedAt, namespace);
      recordLegacyLatestForWallet(walletAddress, cid, updatedAt);

      if (previous && previous !== cid) {
        unpinCid(previous).catch((e) => logger.warn("[web] unpin previous cid (IPFS node) failed:", (e as Error)?.message));
        pinataUnpin(previous).catch((e) => logger.warn("[web] unpin previous cid (Pinata) failed:", (e as Error)?.message));
      }
    }

    pinataPinByHash(cid, "vault").catch((e) => logger.warn("[web] pin cid (Pinata) failed:", (e as Error)?.message));

    uploadVaultBackup(encryptedPayload, walletAddress).catch((e) => {
      console.warn("[ipfs/upload] S3 vault backup failed:", e instanceof Error ? e.message : e);
    });
    return NextResponse.json({ cid, updatedAt, pointerWritten: writePointer }, { headers });
  }



  if (isFragment && body.isDocumentFragment && !isFragmentPinOwner(cid, walletAddress)) {
    const documentLimit = getMaxSecureDocumentsForTier(getWalletTier(walletAddress));
    if (countDocumentPinsForWallet(walletAddress) >= documentLimit) {
      unpinCid(cid).catch((e) => logger.warn("[web] unpin rejected document failed:", (e as Error)?.message));
      return NextResponse.json(
        {
          error: "Limite de documents sécurisés atteinte",
          code: "document_limit_reached",
          limit: documentLimit
        },
        { status: 403, headers }
      );
    }
  }

  pinataPinByHash(cid, isFragment ? "cloud-fragment" : "vault").catch((e) => logger.warn("[web] pin cid (Pinata) failed:", (e as Error)?.message));
  if (isFragment) {
    recordFragmentPin(cid, walletAddress, body.isDocumentFragment ? "document" : body.isCloudFragment ? "cloud" : "other");
  }
  return NextResponse.json({ cid, updatedAt: Date.now() }, { headers });
}