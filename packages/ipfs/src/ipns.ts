// Personal-node transport (self-hosted mode): Kubo RPC + IPNS.
// Wire format validated against kubo v0.43.1 (see spike report 2026-11-11).
import { isIpfsCid, normalizeCid, normalizeVaultLocation } from "./index";

const RPC_ADD_TIMEOUT_MS = 30_000;
const RPC_PUBLISH_TIMEOUT_MS = 90_000; // first DHT publish measured at ~40s
const IPNS_GATEWAY_TIMEOUT_MS = 45_000;

const IPNS_GATEWAYS_DEFAULT = ["https://ipfs.io/ipns", "https://dweb.link/ipns"];

let personalIpnsGateway = "";



export function setPersonalIpnsGateway(gatewayUrl: string): void {
  personalIpnsGateway = (gatewayUrl || "").replace(/\/$/, "");
}

function rpcBase(rpcUrl: string): string {
  return normalizeVaultLocation(rpcUrl).replace(/\/$/, "");
}

async function rpcFetch(
  url: string,
  token: string,
  timeoutMs: number,
  init?: RequestInit
): Promise<Response> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...init,
      headers: { ...(init?.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` },
      signal: controller?.signal,
    });
    if (res.status === 401 || res.status === 403) throw new Error("ipfs-node-unauthorized");
    return res;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg === "ipfs-node-unauthorized") throw e;
    // network refusal, DNS, TLS or timeout: the node is not usable
    throw new Error("ipfs-node-unreachable");
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function multipartBody(content: string): { body: BodyInit; contentType: string } {
  if (typeof FormData !== "undefined") {
    const fd = new FormData();
    if (typeof Blob !== "undefined") {
      fd.append("file", new Blob([content], { type: "application/octet-stream" }), "vault.json");
    } else {
      fd.append("file", content);
    }
    return { body: fd as unknown as BodyInit, contentType: "" };
  }
  // shortcut: manual multipart for runtimes without FormData (validated on undici fetch)
  const boundary = `----vaultkeeper${Math.random().toString(36).slice(2)}`;
  const body =
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="vault.json"\r\n` +
    `Content-Type: application/octet-stream\r\n\r\n${content}\r\n--${boundary}--\r\n`;
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** Adds the encrypted vault payload to the personal node, returns the CID. */
export async function publishToNode(rpcUrl: string, token: string, content: string): Promise<string> {
  const { body, contentType } = multipartBody(content);
  const headers: Record<string, string> = {};
  if (contentType) headers["Content-Type"] = contentType;
  const res = await rpcFetch(`${rpcBase(rpcUrl)}/api/v0/add?cid-version=1`, token, RPC_ADD_TIMEOUT_MS, {
    method: "POST",
    body,
    headers,
  });
  if (!res.ok) throw new Error(`ipfs-publish-failed-${res.status}`);
  const json = await res.json().catch(() => null as { Hash?: string } | null);
  const cid = json?.Hash;
  if (!cid || !isIpfsCid(cid)) throw new Error(`ipfs-publish-failed-${res.status}`);
  return cid;
}

/** Republishes the IPNS name to the given CID (fast: does not resolve the previous value). */
export async function publishIpnsName(rpcUrl: string, token: string, keyName: string, cid: string): Promise<void> {
  const q = new URLSearchParams({ arg: `/ipfs/${normalizeCid(cid)}`, key: normalizeVaultLocation(keyName), resolve: "false" });
  const res = await rpcFetch(`${rpcBase(rpcUrl)}/api/v0/name/publish?${q}`, token, RPC_PUBLISH_TIMEOUT_MS, { method: "POST" });
  if (!res.ok) throw new Error(`ipfs-publish-failed-${res.status}`);
}

/** Unpins a CID on the personal node so repo gc can reclaim it (app-level deletes). */
export async function unpinFromNode(rpcUrl: string, token: string, cid: string): Promise<void> {
  const q = new URLSearchParams({ arg: normalizeCid(cid) });
  const res = await rpcFetch(`${rpcBase(rpcUrl)}/api/v0/pin/rm?${q}`, token, RPC_ADD_TIMEOUT_MS, { method: "POST" });
  if (!res.ok) throw new Error(`ipfs-unpin-failed-${res.status}`);
}

/** Generates (or returns the existing) dedicated IPNS key, returns its IPNS name (Id). */
export async function createIpnsKey(rpcUrl: string, token: string, keyName: string): Promise<string> {
  const base = rpcBase(rpcUrl);
  const gen = new URLSearchParams({ arg: normalizeVaultLocation(keyName), type: "rsa", size: "2048" });
  const res = await rpcFetch(`${base}/api/v0/key/gen?${gen}`, token, RPC_PUBLISH_TIMEOUT_MS, { method: "POST" });
  if (res.ok) {
    const json = await res.json().catch(() => null as { Id?: string; Keys?: { Id: string }[] } | null);
    const id = json?.Id || json?.Keys?.[0]?.Id; // kubo returns flat {Name,Id}; docs mention {Keys:[...]}
    if (id) return id;
  }
  // Idempotent path: the key already exists -> look it up instead of failing.
  const list = await rpcFetch(`${base}/api/v0/key/list`, token, RPC_ADD_TIMEOUT_MS, { method: "POST" });
  if (list.ok) {
    const json = await list.json().catch(() => null as { Keys?: { Name: string; Id: string }[] } | null);
    const found = json?.Keys?.find((k: { Name: string; Id: string }) => k.Name === keyName);
    if (found?.Id) return found.Id;
  }
  throw new Error(`ipfs-keygen-failed-${res.status}`);
}

function cidFromIpfsPath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  const i = parts.indexOf("ipfs");
  const cid = i >= 0 ? parts[i + 1] : undefined;
  return cid && isIpfsCid(cid) ? cid : null;
}

async function resolveIpnsFromGateway(base: string, name: string): Promise<string> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), IPNS_GATEWAY_TIMEOUT_MS) : null;
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/${encodeURIComponent(name)}`, { signal: controller?.signal });
    if (!res.ok) throw new Error(`ipns-resolve-failed`);
    // gateway followed a redirect to /ipfs/<cid> (res.url can be empty on some runtimes)
    const fromUrl = res.url ? cidFromIpfsPath(new URL(res.url).pathname) : null;
    if (fromUrl) return fromUrl;
    // kubo's own gateway answers /ipns directly and exposes the roots
    const roots = res.headers.get("x-ipfs-roots");
    if (roots) {
      const cid = roots.split(",")[0].trim();
      if (isIpfsCid(cid)) return cid;
    }
    throw new Error("ipns-resolve-failed");
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/** Authoritative IPNS resolution via the personal node's RPC (name/resolve nocache):
 *  the local gateway caches IPNS records, so a same-node read-after-write would serve stale. */
export async function resolveIpnsOnNode(rpcUrl: string, token: string, name: string): Promise<string> {
  const q = new URLSearchParams({ arg: `/ipns/${normalizeVaultLocation(name)}`, nocache: "true" });
  const res = await rpcFetch(`${rpcBase(rpcUrl)}/api/v0/name/resolve?${q}`, token, IPNS_GATEWAY_TIMEOUT_MS, { method: "POST" });
  if (!res.ok) throw new Error(`ipns-resolve-failed-${res.status}`);
  const json = await res.json().catch(() => null as { Path?: string } | null);
  const cid = json?.Path ? cidFromIpfsPath(json.Path) : null;
  if (!cid) throw new Error("ipns-resolve-failed");
  return cid;
}

/** Resolves an IPNS name to the current CID. Personal node gateway first, public gateways as fallback. */
export async function resolveIpns(name: string): Promise<string> {
  const id = normalizeVaultLocation(name);
  const gateways = [personalIpnsGateway, ...IPNS_GATEWAYS_DEFAULT].filter(Boolean);
  let last: unknown = null;
  for (const base of gateways) {
    try {
      return await resolveIpnsFromGateway(base, id);
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("ipns-resolve-failed");
}