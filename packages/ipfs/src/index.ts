





const IPFS_GATEWAYS_DEFAULT = ["https://ipfs.vaultkeepr.xyz/ipfs", "https://gateway.pinata.cloud/ipfs"];
const FETCH_TIMEOUT_MS = 30_000;

const IPFS_GATEWAY_TIMEOUT_MS = 15_000;
const MAX_GATEWAY_REDIRECTS = 5;
const MAX_CID_LENGTH = 256;
const CID_V0_RE = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/;
const BASE32_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const IS_NODE_RUNTIME =
  typeof process !== "undefined" &&
  !!(process as { versions?: { node?: string } }).versions?.node;

let customIpfsGateways: string[] = [];

function decodeBase32(value: string): Uint8Array | null {
  if (!value || !/^[a-z2-7]+$/.test(value)) return null;
  const out: number[] = [];
  let buffer = 0;
  let bitsLeft = 0;
  for (const ch of value) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) return null;
    buffer = (buffer << 5) | idx;
    bitsLeft += 5;
    while (bitsLeft >= 8) {
      bitsLeft -= 8;
      out.push((buffer >>> bitsLeft) & 0xff);
    }
    buffer &= (1 << bitsLeft) - 1;
  }
  // Canonical unpadded base32 leaves only zero bits in the final partial group.
  if (bitsLeft > 0 && buffer !== 0) return null;
  return Uint8Array.from(out);
}

function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } | null {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length && shift <= 28) {
    const b = bytes[pos++];
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value: value >>> 0, next: pos };
    shift += 7;
  }
  return null;
}

function isCidV1Base32(value: string): boolean {
  if (!value.startsWith("b") || value.length < 8) return false;
  const bytes = decodeBase32(value.slice(1));
  if (!bytes || bytes.length < 4) return false;
  const version = readVarint(bytes, 0);
  if (!version || version.value !== 1) return false;
  const codec = readVarint(bytes, version.next);
  if (!codec) return false;
  const hashCode = readVarint(bytes, codec.next);
  if (!hashCode) return false;
  const hashSize = readVarint(bytes, hashCode.next);
  if (!hashSize || hashSize.value <= 0) return false;
  return hashSize.next + hashSize.value === bytes.length;
}

function normalizeGatewayBase(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    if (parsed.search || parsed.hash) return null;
    let base = trimmed;
    while (base.endsWith("/")) base = base.slice(0, -1);
    return base;
  } catch {
    return null;
  }
}

export function setIpfsGateways(gateways: string[]): void {
  const list = Array.isArray(gateways) ? gateways : [];
  customIpfsGateways = list
    .map((g) => normalizeGatewayBase(g))
    .filter((g): g is string => !!g);
}


export function isIpfsCid(id: string): boolean {
  if (typeof id !== "string") return false;
  const s = id.trim();
  if (!s || s.length > MAX_CID_LENGTH) return false;
  if (CID_V0_RE.test(s)) return true;
  return isCidV1Base32(s);
}




export function isS3Cid(id: string): boolean {
  return typeof id === "string" && id.trim().startsWith("s3_");
}

export function normalizeVaultLocation(input: string): string {
  const s = (input || "").trim();
  if (!s) throw new Error("Identifiant vide.");
  return s;
}


export function normalizeCid(input: string): string {
  return normalizeVaultLocation(input);
}

function isIpLiteral(hostname: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(":");
}

function allowedRedirectTarget(initial: URL, current: URL, location: string): URL | null {
  let next: URL;
  try {
    next = new URL(location, current);
  } catch {
    return null;
  }
  if (next.protocol !== initial.protocol) return null;
  if (next.username || next.password) return null;
  if (next.port !== initial.port) return null;
  const sameHost = next.hostname === initial.hostname;
  const subdomain =
    initial.protocol === "https:" &&
    !isIpLiteral(initial.hostname) &&
    initial.hostname.includes(".") &&
    next.hostname.endsWith(`.${initial.hostname}`);
  return sameHost || subdomain ? next : null;
}

async function fetchGatewayWithRedirects(url: URL, signal?: AbortSignal): Promise<Response> {
  if (!IS_NODE_RUNTIME) {
    return fetch(url.toString(), { signal, redirect: "follow" });
  }
  let current = url;
  for (let redirects = 0; redirects <= MAX_GATEWAY_REDIRECTS; redirects++) {
    const res = await fetch(current.toString(), { signal, redirect: "manual" });
    if (!REDIRECT_STATUSES.has(res.status)) return res;
    const location = res.headers.get("location");
    if (!location) throw new Error("Redirection de passerelle IPFS sans destination.");
    if (redirects === MAX_GATEWAY_REDIRECTS) break;
    const next = allowedRedirectTarget(url, current, location);
    if (!next) throw new Error("Redirection de passerelle IPFS refusee.");
    current = next;
  }
  throw new Error("Trop de redirections de passerelle IPFS.");
}

function fetchIpfsFromGateway(base: string, id: string): Promise<string> {
  const baseUrl = normalizeGatewayBase(base);
  if (!baseUrl) return Promise.reject(new Error("Passerelle IPFS invalide."));
  if (!isIpfsCid(id)) return Promise.reject(new Error("CID IPFS invalide."));
  const cid = id.trim();
  let url: URL;
  try {
    url = new URL(`${baseUrl}/${encodeURIComponent(cid)}`);
  } catch {
    return Promise.reject(new Error("URL de passerelle IPFS invalide."));
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), IPFS_GATEWAY_TIMEOUT_MS) : null;
  return fetchGatewayWithRedirects(url, controller?.signal).
  then((res) => {
    if (timeoutId) clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }).
  catch((e) => {
    if (timeoutId) clearTimeout(timeoutId);
    throw e;
  });
}


async function fetchFromIpfsGateways(cid: string): Promise<string> {
  const id = normalizeVaultLocation(cid);
  if (!isIpfsCid(id)) throw new Error("CID IPFS invalide.");
  const gateways = [...customIpfsGateways, ...IPFS_GATEWAYS_DEFAULT].filter(Boolean);
  if (gateways.length === 0) {
    throw new Error("Impossible de récupérer le contenu depuis IPFS.");
  }
  const attempts = gateways.map((base) => fetchIpfsFromGateway(base, id));
  try {
    return await Promise.any(attempts);
  } catch {
    throw new Error("Impossible de récupérer le contenu depuis IPFS.");
  }
}


async function fetchFromS3(contentId: string, walletAddress?: string): Promise<string> {
  const base =
  typeof process !== "undefined" && (process as {env?: Record<string, string>;}).env?.NEXT_PUBLIC_APP_URL ||
  typeof process !== "undefined" && (process as {env?: Record<string, string>;}).env?.EXPO_PUBLIC_API_URL ||
  "https://app.vaultkeepr.xyz";

  const params = new URLSearchParams({ cid: contentId });
  if (walletAddress) params.set("wallet", walletAddress.toLowerCase());

  const url = `${base}/api/cloud/download?${params.toString()}`;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;

  try {
    const res = await fetch(url, { signal: controller?.signal });
    if (timeoutId) clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`S3 fetch: ${res.status}`);
    return res.text();
  } catch (e) {
    if (timeoutId) clearTimeout(timeoutId);
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("AbortError") || msg.includes("abort")) {
      throw new Error("Delai de connexion depasse (30 s).");
    }
    throw e;
  }
}


export async function fetchFromStorage(txId: string, walletAddress?: string): Promise<string> {
  const id = normalizeVaultLocation(txId);


  if (isS3Cid(id)) {
    return fetchFromS3(id, walletAddress);
  }

  if (isIpfsCid(id)) {
    return fetchFromIpfsGateways(id);
  }

  throw new Error("Identifiant de stockage non reconnu (CID IPFS attendu).");
}


export async function fetchFromIpfs(txId: string): Promise<string> {
  return fetchFromStorage(txId);
}


const envGateway =
typeof process !== "undefined" && (process as {env?: Record<string, string>;}).env?.EXPO_PUBLIC_IPFS_GATEWAY ||
typeof process !== "undefined" && (process as {env?: Record<string, string>;}).env?.NEXT_PUBLIC_IPFS_GATEWAY;
if (envGateway) {
  setIpfsGateways([envGateway]);
}

export * from "./ipns";
