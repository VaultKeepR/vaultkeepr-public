import { isOwnedSmartAccount } from "@/lib/walletNamespace";
import type { WalletNamespace } from "@/app/api/vault-cid/store";





import { NextRequest, NextResponse } from "next/server";
import FormData from "form-data";
import { verifyAutosaveDelegationSignature } from "@/lib/verifyAutosaveDelegation";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCidStore, persistCidStore, getCidForWallet, setCidForWallet, pointerMoved } from "@/app/api/vault-cid/store";
import { legacyWriteDecision } from "@/lib/walletMove";
import { recordFragmentPin } from "../fragment-pins";
import { verifyWalletAuth, extractWalletAuth } from "@/lib/walletAuth";
import { OWNER_ACTIONS, checkDatedOwnerProof, isDatedMessage } from "@/lib/ownerProof";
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

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`ipfs-upload:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const headers = corsHeaders(request);

  let body: {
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

  try {

    const contentLength = parseInt(request.headers.get("content-length") || "0", 10);
    if (contentLength > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Payload trop volumineux (max 5MB)" }, { status: 413, headers });
    }
    const raw = await request.text();
    if (raw.length > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Payload trop volumineux (max 5MB)" }, { status: 413, headers });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers });
  }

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
    } catch (e: any) {
      console.error("[ipfs/upload] JSON.parse failed. encryptedPayload starts with:", typeof encryptedPayload === 'string' ? encryptedPayload.slice(0, 100) : typeof encryptedPayload, "Error:", e.message);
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
  if (!isFragment) {
    let authenticated = false;

    console.log("[ipfs/upload] auth check:", {
      hasDelegSig: !!delegationSignature,
      hasSessionId: !!sessionId,
      expiryTimestamp,
      hasWalletSig: !!walletSig,
      hasWalletMsg: !!walletMsg,
      authType: body.authType,
      wallet: walletAddress?.slice(0, 12)
    });


    if (delegationSignature && sessionId && expiryTimestamp > 0) {
      if (Date.now() >= expiryTimestamp * 1000) {
        console.warn("[ipfs/upload] delegation expired for", walletAddress?.slice(0, 12));
        return NextResponse.json({ error: "Delegation expiree" }, { status: 403, headers });
      }
      try {
        authenticated = await verifyAutosaveDelegationSignature(
          walletAddress,
          delegationSignature,
          sessionId,
          expiryTimestamp,
          { authType: body.authType || undefined }
        );
        console.log("[ipfs/upload] delegation verified:", authenticated);
      } catch (verifyErr: any) {
        console.error("[ipfs/upload] verifyDelegation CRASHED:", verifyErr?.message || verifyErr);
        authenticated = false;
      }
    }


    if (!authenticated && delegationSignature && sessionId && expiryTimestamp > 0) {
      if (await isOwnedSmartAccount({ wallet: walletAddress, delegationSignature, sessionId, expiryTimestamp, authType: body.authType || undefined })) {
        authenticated = true;
        namespace = "sa";
      }
    }

    // A dated owner proof is checked by its own rule; a refused one never reaches the legacy rule below.
    const datedMain = walletSig && walletMsg && isDatedMessage(walletMsg)
      ? await checkDatedOwnerProof({ owner: walletAddress, signature: walletSig, message: walletMsg, allowed: OWNER_ACTIONS.upload })
      : null;
    if (datedMain?.ok) authenticated = true;
    if (!authenticated && walletSig && walletMsg && !datedMain) {

      if (body.authType === "passkey-ecdsa") {
        const { verifyPasskeyEcdsaSignature } = await import("@/lib/passkeyAuth");
        const { getCidStore } = await import("@/app/api/vault-cid/store");
        const r = await verifyPasskeyEcdsaSignature(
          walletAddress.toLowerCase(),
          walletSig,
          walletMsg,
          {
            serverStoredCidForSynthetic: getCidStore().get(walletAddress)?.cid ?? null
          }
        );
        authenticated = r.ok;
      } else {
        try {
          const { createPublicClient, http } = await import("viem");
          const { base } = await import("viem/chains");
          const pubClient = createPublicClient({ chain: base, transport: http() });
          authenticated = await pubClient.verifyMessage({
            address: walletAddress as `0x${string}`,
            message: walletMsg,
            signature: walletSig as `0x${string}`
          });
        } catch {authenticated = false;}
      }
    }

    if (!authenticated) {
      console.warn("[ipfs/upload] auth FAILED for", walletAddress?.slice(0, 12));
      return NextResponse.json({ error: "Delegation invalide" }, { status: 403, headers });
    }
  } else {
    const fragmentAuth = await verifyWalletAuth(extractWalletAuth(body), OWNER_ACTIONS.upload);
    if (!fragmentAuth) {
      return NextResponse.json({ error: "Authentification requise (delegation ou signature)" }, { status: 403, headers });
    }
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



  pinataPinByHash(cid, isFragment ? "cloud-fragment" : "vault").catch((e) => logger.warn("[web] pin cid (Pinata) failed:", (e as Error)?.message));
  if (isFragment) {
    recordFragmentPin(cid, walletAddress);
  }
  return NextResponse.json({ cid, updatedAt: Date.now() }, { headers });
}