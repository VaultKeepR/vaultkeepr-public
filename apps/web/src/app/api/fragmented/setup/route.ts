import { NextRequest, NextResponse } from "next/server";
import FormData from "form-data";
import { verifyMessage } from "viem";
import { verifyAutosaveDelegationSignature } from "@/lib/verifyAutosaveDelegation";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getFragmentedStore, persistFragmentedStore, type FragmentedManifestEntry } from "../store";
import { getCorsHeaders, normalizeAndValidateAddress } from "@/lib/cors";
import { isAAAuthRequired, isAAGateApplicable, resolveFragmentedAuthPath, verifyAAOwnerSignature } from "@/lib/fragmentedSetupAuth";
import { isAnyWalletPremium } from "@/app/api/premium/checkPremium";


function corsHeaders(request?: NextRequest | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}



async function addToIpfsNode(content: string): Promise<string> {
  const apiUrl = process.env.IPFS_API_URL || "http://127.0.0.1:5001";
  const form = new FormData();
  form.append("file", Buffer.from(content, "utf8"), { filename: "blob.json" });

  const body = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    form.on("data", (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    form.on("end", () => resolve(Buffer.concat(chunks)));
    form.on("error", reject);
    form.resume();
  });

  const res = await fetch(`${apiUrl}/api/v0/add?pin=true`, {
    method: "POST",
    body: new Uint8Array(body),
    headers: form.getHeaders()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`IPFS add failed: ${res.status} ${text}`);
  }

  const result = (await res.json()) as {Hash?: string;};
  const cid = result?.Hash?.trim();
  if (!cid) throw new Error("IPFS add: pas de CID retourné");
  return cid;
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`fragmented-setup:${ip}`, { max: 3, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    lookupIdHash?: string;
    encryptedVault?: string;
    encryptedParts?: Array<{version: number;fragmentIndex: number;ciphertext: string;nonce: string;}>;
    threshold?: number;
    total?: number;
    walletAddress?: string;
    ownerAddress?: string;
    signature?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
  };

  const MAX_SETUP_BODY_BYTES = 5 * 1024 * 1024;
  try {
    const contentLength = parseInt(request.headers.get("content-length") || "0", 10);
    if (contentLength > MAX_SETUP_BODY_BYTES) {
      return NextResponse.json({ error: "Payload trop volumineux (max 5MB)" }, { status: 413, headers: corsHeaders(request) });
    }
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_SETUP_BODY_BYTES) {
      return NextResponse.json({ error: "Payload trop volumineux (max 5MB)" }, { status: 413, headers: corsHeaders(request) });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400, headers: corsHeaders(request) });
  }


  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const ownerAddress = body.ownerAddress ? normalizeAndValidateAddress(body.ownerAddress) : "";
  const signature = (body.signature || "").trim();
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400, headers: corsHeaders(request) });
  }

  const authPath = resolveFragmentedAuthPath(body);
  let authValid = false;
  if (authPath === "delegation") {
    if (Date.now() >= expiryTimestamp * 1000) {
      return NextResponse.json({ error: "Délégation expirée" }, { status: 403, headers: corsHeaders(request) });
    }
    authValid = await verifyAutosaveDelegationSignature(walletAddress, delegationSignature, sessionId, expiryTimestamp);
  } else if (authPath === "signature") {
    const message = `VaultKeepR Fragmented Setup:${walletAddress}`;
    if (ownerAddress) {
      authValid = await verifyAAOwnerSignature({
        message,
        signature,
        ownerAddress,
        claimedAA: walletAddress
      });
    } else if (isAAAuthRequired() && isAAGateApplicable(body)) {
      authValid = false;
    } else {
      try {
        authValid = await verifyMessage({
          address: walletAddress as `0x${string}`,
          message,
          signature: signature as `0x${string}`
        });
      } catch {authValid = false;}
    }
  }

  if (!authValid) {
    return NextResponse.json({ error: "Signature ou délégation invalide" }, { status: 403, headers: corsHeaders(request) });
  }
  if (!isAnyWalletPremium(walletAddress, ownerAddress)) {
    return NextResponse.json({ error: "Premium requis pour le Shamir." }, { status: 403, headers: corsHeaders(request) });
  }

  const lookupIdHash = (body.lookupIdHash || "").trim();
  const encryptedVault = body.encryptedVault;
  const encryptedParts = body.encryptedParts;

  if (!lookupIdHash || lookupIdHash.length !== 64 || !/^[a-f0-9]+$/.test(lookupIdHash)) {
    return NextResponse.json(
      { error: "lookupIdHash requis (64 hex)" },
      { status: 400, headers: corsHeaders(request) }
    );
  }
  if (!encryptedVault) {
    return NextResponse.json({ error: "encryptedVault requis" }, { status: 400, headers: corsHeaders(request) });
  }
  if (!Array.isArray(encryptedParts) || encryptedParts.length === 0) {
    return NextResponse.json({ error: "encryptedParts requis (array)" }, { status: 400, headers: corsHeaders(request) });
  }

  const threshold = body.threshold ?? 3;
  const total = body.total ?? 5;
  if (
    !Number.isInteger(total) || total < 2 || total > 16 ||
    !Number.isInteger(threshold) || threshold < 1 || threshold > total
  ) {
    return NextResponse.json({ error: "threshold/total invalides" }, { status: 400, headers: corsHeaders(request) });
  }
  if (encryptedParts.length > total) {
    return NextResponse.json({ error: "encryptedParts invalides" }, { status: 400, headers: corsHeaders(request) });
  }
  const seenIndexes = new Set<number>();
  for (const part of encryptedParts) {
    if (
      !part || typeof part !== "object" ||
      !Number.isInteger(part.fragmentIndex) || part.fragmentIndex < 0 || part.fragmentIndex >= total ||
      typeof part.ciphertext !== "string" || typeof part.nonce !== "string" ||
      seenIndexes.has(part.fragmentIndex)
    ) {
      return NextResponse.json({ error: "encryptedParts invalides" }, { status: 400, headers: corsHeaders(request) });
    }
    seenIndexes.add(part.fragmentIndex);
  }

  try {
    const vaultCid = await addToIpfsNode(encryptedVault);
    const partEntries: Array<[string, string]> = [];
    for (const p of encryptedParts) {
      const partJson = JSON.stringify(p);
      partEntries.push([String(p.fragmentIndex), await addToIpfsNode(partJson)]);
    }
    const partCids = Object.fromEntries(partEntries) as unknown as Record<number, string>;

    const manifest: FragmentedManifestEntry = {
      version: 5 as const,
      lookupIdHash,
      vaultCid,
      threshold,
      total,
      partCids,
      updatedAt: Date.now()
    };

    const store = getFragmentedStore();
    store.set(lookupIdHash, manifest);
    persistFragmentedStore();

    return NextResponse.json({ manifest }, { headers: corsHeaders(request) });
  } catch (e) {
    return NextResponse.json(
      { error: "Upload IPFS échoué" },
      { status: 500, headers: corsHeaders(request) }
    );
  }
}
