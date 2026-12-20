import { createPublicClient, http, recoverMessageAddress, verifyMessage } from "viem";
import { base } from "viem/chains";
import { verifyAAAuth } from "@vaultkeepr/smart-account";
import { autosaveDelegationVerifyMessages } from "@vaultkeepr/wallet-messages";
import { updateFragmentedStore, FragmentedStoreBusyError, type FragmentedManifestEntry } from "./store";

interface RateLimitOptions {
  max: number;
  windowMs: number;
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

const buckets = new Map<string, TokenBucket>();
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup(windowMs: number): void {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.lastRefill > windowMs * 2) {
      buckets.delete(key);
    }
  }
}

function checkRateLimit(
  identifier: string,
  options: RateLimitOptions
): { allowed: true } | { allowed: false; retryAfterMs: number } {
  const { max, windowMs } = options;
  const now = Date.now();

  cleanup(windowMs);

  let bucket = buckets.get(identifier);
  if (!bucket) {
    bucket = { tokens: max - 1, lastRefill: now };
    buckets.set(identifier, bucket);
    return { allowed: true };
  }

  const elapsed = now - bucket.lastRefill;
  const refill = Math.floor((elapsed / windowMs) * max);
  if (refill > 0) {
    bucket.tokens = Math.min(max, bucket.tokens + refill);
    bucket.lastRefill = now;
  }

  if (bucket.tokens > 0) {
    bucket.tokens--;
    return { allowed: true };
  }

  const msPerToken = windowMs / max;
  const retryAfterMs = Math.ceil(msPerToken - (elapsed % msPerToken));
  return { allowed: false, retryAfterMs };
}

const TRUSTED_PROXY_IPS: Set<string> = (() => {
  const raw = process.env.TRUSTED_PROXY_IPS || "";
  if (!raw.trim()) return new Set<string>();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
})();

function getClientIp(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip");
  if (cf) return cf.trim();

  const realIp = headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  if (TRUSTED_PROXY_IPS.size > 0) {
    const xfwd = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (xfwd) return xfwd;
  }

  return "unknown";
}

function rateLimitResponse(retryAfterMs: number): Response {
  return new Response(
    JSON.stringify({ error: "Too many requests. Please try again later." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(Math.ceil(retryAfterMs / 1000))
      }
    }
  );
}

const ALLOWED_ORIGINS = new Set([
  "https://app.vaultkeepr.xyz",
  "https://vault.vaultkeepr.xyz",
  "https://cloud.vaultkeepr.xyz",
  "https://secret.vaultkeepr.xyz",
  "https://vaultkeepr.xyz",
  "https://www.vaultkeepr.xyz"
]);

if (process.env.NODE_ENV === "development") {
  ALLOWED_ORIGINS.add("http://localhost:3000");
  ALLOWED_ORIGINS.add("http://localhost:3001");
}

function getCorsHeaders(requestOrigin: string | null): Record<string, string> {
  const isExtension = requestOrigin?.startsWith("chrome-extension://");
  const allowed = requestOrigin && (ALLOWED_ORIGINS.has(requestOrigin) || isExtension);

  return {
    "Access-Control-Allow-Origin": allowed ? requestOrigin : "https://app.vaultkeepr.xyz",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function corsHeaders(request?: Request | null): Record<string, string> {
  const origin = request?.headers?.get("origin") ?? null;
  return getCorsHeaders(origin);
}

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {}
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {})
    }
  });
}

function isValidWalletAddress(addr: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(addr);
}

function normalizeAndValidateAddress(addr: string): string {
  const normalized = (addr || "").trim().toLowerCase();
  if (!normalized || !isValidWalletAddress(normalized)) return "";
  return normalized;
}

const AA_CACHE_CAP = 500;
const aaOwnerCache = new Map<string, string>();
const AA_GATE_EXEMPT_PATHS = ["delegation"] as const;

type FragmentedAuthPath = (typeof AA_GATE_EXEMPT_PATHS)[number] | "signature" | "none";

interface FragmentedSetupAuthBody {
  delegationSignature?: string;
  sessionId?: string;
  expiryTimestamp?: number;
  signature?: string;
  authType?: string;
}

export interface FragmentedPasskeyProof {
  walletAddress: string;
  message: string;
  signature: string;
}

export type FragmentedPasskeyVerifier = (
  proof: FragmentedPasskeyProof
) => boolean | Promise<boolean>;

export interface FragmentedSetupHandlerOptions {
  verifyPasskey?: FragmentedPasskeyVerifier;
}

export interface FragmentedSetupHandler {
  POST: (request: Request) => Promise<Response>;
  OPTIONS: (request: Request) => Response;
}

const PASSKEY_AUTH_TYPE = "passkey-ecdsa";

function isAAAuthRequired(): boolean {
  return process.env.VK_REQUIRE_AA_AUTH === "1";
}

function resolveFragmentedAuthPath(body: FragmentedSetupAuthBody): FragmentedAuthPath {
  if (
    (body.delegationSignature || "").trim() &&
    (body.sessionId || "").trim() &&
    Number(body.expiryTimestamp) > 0
  ) {
    return "delegation";
  }
  return (body.signature || "").trim() ? "signature" : "none";
}

function isAAGateApplicable(body: FragmentedSetupAuthBody): boolean {
  return !(AA_GATE_EXEMPT_PATHS as readonly string[]).includes(
    resolveFragmentedAuthPath(body)
  );
}

async function verifyAAOwnerSignature(params: {
  message: string;
  signature: string;
  ownerAddress: string;
  claimedAA: string;
}): Promise<boolean> {
  const owner = params.ownerAddress.toLowerCase();
  const claimed = params.claimedAA.toLowerCase();
  const cached = aaOwnerCache.get(owner);
  if (cached) {
    if (cached !== claimed) return false;
    try {
      const pubClient = createPublicClient({ chain: base, transport: http() });
      return await pubClient.verifyMessage({
        address: params.ownerAddress as `0x${string}`,
        message: params.message,
        signature: params.signature as `0x${string}`
      });
    } catch {
      return false;
    }
  }
  try {
    const result = await verifyAAAuth({
      signature: params.signature,
      message: params.message,
      claimedOwner: params.ownerAddress as `0x${string}`,
      claimedAA: params.claimedAA as `0x${string}`,
      timestamp: Date.now()
    });
    if (!result.ok) return false;
    if (!aaOwnerCache.has(owner) && aaOwnerCache.size >= AA_CACHE_CAP) {
      const oldest = aaOwnerCache.keys().next().value;
      if (oldest !== undefined) aaOwnerCache.delete(oldest);
    }
    aaOwnerCache.set(owner, result.aaAddress.toLowerCase());
    return true;
  } catch {
    return false;
  }
}

async function verifyAutosaveDelegationSignature(
  walletAddressLower: string,
  delegationSignature: string,
  sessionId: string,
  expiryTimestamp: number
): Promise<boolean> {
  if (Date.now() >= expiryTimestamp * 1000) {
    return false;
  }
  const sig = delegationSignature.trim();
  const want = walletAddressLower.trim().toLowerCase();

  if (sig.startsWith("0xpasskey")) {
    return false;
  }

  for (const message of autosaveDelegationVerifyMessages(sessionId, expiryTimestamp)) {
    try {
      const recovered = await recoverMessageAddress({
        message,
        signature: sig as `0x${string}`
      });
      if (recovered.toLowerCase() === want) return true;
    } catch {
      continue;
    }
  }
  return false;
}

async function verifyHostPasskeyProof(
  verifier: FragmentedPasskeyVerifier | undefined,
  proof: FragmentedPasskeyProof
): Promise<boolean> {
  if (typeof verifier !== "function") return false;
  if (!proof.signature || proof.signature.startsWith("0xpasskey")) return false;

  try {
    const result = await verifier({ ...proof });
    return result === true;
  } catch {
    return false;
  }
}

async function addToIpfsNode(content: string): Promise<string> {
  const apiUrl = process.env.IPFS_API_URL || "http://127.0.0.1:5001";
  const form = new FormData();
  form.append("file", new Blob([content], { type: "application/json" }), "blob.json");

  const serialized = new Response(form);
  const body = new Uint8Array(await serialized.arrayBuffer());
  const contentType = serialized.headers.get("content-type");
  const headers: Record<string, string> = {};
  if (contentType) headers["content-type"] = contentType;

  const res = await fetch(`${apiUrl}/api/v0/add?pin=true`, {
    method: "POST",
    body,
    headers
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`IPFS add failed: ${res.status} ${text}`);
  }

  const result = (await res.json()) as { Hash?: string };
  const cid = result?.Hash?.trim();
  if (!cid) throw new Error("IPFS add: pas de CID retourné");
  return cid;
}

interface FragmentedSetupBody extends FragmentedSetupAuthBody {
  lookupIdHash?: string;
  encryptedVault?: string;
  encryptedParts?: Array<{
    version: number;
    fragmentIndex: number;
    ciphertext: string;
    nonce: string;
  }>;
  threshold?: number;
  total?: number;
  walletAddress?: string;
  ownerAddress?: string;
}

function optionsResponse(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function createFragmentedSetupHandler(
  options: FragmentedSetupHandlerOptions = {}
): FragmentedSetupHandler {
  if (options.verifyPasskey !== undefined && typeof options.verifyPasskey !== "function") {
    throw new TypeError("verifyPasskey must be a function");
  }
  const verifyPasskey = options.verifyPasskey;

  return {
    POST: (request: Request) => handlePost(request, verifyPasskey),
    OPTIONS: optionsResponse
  };
}

export async function OPTIONS(request: Request): Promise<Response> {
  return optionsResponse(request);
}

export async function POST(request: Request): Promise<Response> {
  return handlePost(request, undefined);
}

async function handlePost(
  request: Request,
  verifyPasskey: FragmentedPasskeyVerifier | undefined
): Promise<Response> {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`fragmented-setup:${ip}`, { max: 3, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: FragmentedSetupBody;

  try {
    body = (await request.json()) as FragmentedSetupBody;
  } catch {
    return jsonResponse(
      { error: "Body JSON invalide" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const ownerAddress = body.ownerAddress ? normalizeAndValidateAddress(body.ownerAddress) : "";
  const signature = (body.signature || "").trim();
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;
  const authType = typeof body.authType === "string" ? body.authType.trim() : "";

  if (!walletAddress) {
    return jsonResponse(
      { error: "adresse de compte requise" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const authPath = resolveFragmentedAuthPath(body);
  let authValid = false;
  if (authPath === "delegation") {
    if (Date.now() >= expiryTimestamp * 1000) {
      return jsonResponse(
        { error: "Délégation expirée" },
        { status: 403, headers: corsHeaders(request) }
      );
    }
    authValid = await verifyAutosaveDelegationSignature(
      walletAddress,
      delegationSignature,
      sessionId,
      expiryTimestamp
    );
  } else if (authPath === "signature") {
    const message = `VaultKeepR Fragmented Setup:${walletAddress}`;
    if (authType === PASSKEY_AUTH_TYPE) {
      if (
        ownerAddress ||
        signature.startsWith("0xpasskey") ||
        (isAAAuthRequired() && isAAGateApplicable(body))
      ) {
        authValid = false;
      } else {
        authValid = await verifyHostPasskeyProof(verifyPasskey, {
          walletAddress,
          message,
          signature
        });
      }
    } else if (ownerAddress) {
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
      } catch {
        authValid = false;
      }
    }
  }

  if (!authValid) {
    return jsonResponse(
      { error: "Signature ou délégation invalide" },
      { status: 403, headers: corsHeaders(request) }
    );
  }

  const lookupIdHash = (body.lookupIdHash || "").trim();
  const encryptedVault = body.encryptedVault;
  const encryptedParts = body.encryptedParts;

  if (!lookupIdHash || lookupIdHash.length !== 64 || !/^[a-f0-9]+$/.test(lookupIdHash)) {
    return jsonResponse(
      { error: "lookupIdHash requis (64 hex)" },
      { status: 400, headers: corsHeaders(request) }
    );
  }
  if (!encryptedVault) {
    return jsonResponse(
      { error: "encryptedVault requis" },
      { status: 400, headers: corsHeaders(request) }
    );
  }
  if (!Array.isArray(encryptedParts) || encryptedParts.length === 0) {
    return jsonResponse(
      { error: "encryptedParts requis (array)" },
      { status: 400, headers: corsHeaders(request) }
    );
  }

  const threshold = body.threshold ?? 3;
  const total = body.total ?? 5;

  try {
    const vaultCid = await addToIpfsNode(encryptedVault);
    const partCids: Record<number, string> = {};
    for (const p of encryptedParts) {
      const idx = p.fragmentIndex;
      const partJson = JSON.stringify(p);
      partCids[idx] = await addToIpfsNode(partJson);
    }

    const manifest: FragmentedManifestEntry = {
      version: 5 as const,
      lookupIdHash,
      vaultCid,
      threshold,
      total,
      partCids,
      updatedAt: Date.now()
    };

    const result = await updateFragmentedStore(lookupIdHash, manifest);

    return jsonResponse(
      { manifest: result.entry },
      { headers: corsHeaders(request) }
    );
  } catch (e) {
    if (e instanceof FragmentedStoreBusyError) {
      return jsonResponse(
        { error: "Service temporairement indisponible" },
        { status: 503, headers: corsHeaders(request) }
      );
    }
    return jsonResponse(
      { error: "Upload IPFS échoué" },
      { status: 500, headers: corsHeaders(request) }
    );
  }
}
