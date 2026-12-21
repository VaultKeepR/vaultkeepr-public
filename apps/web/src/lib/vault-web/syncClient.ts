import { fetchVaultStorage } from "./storageClient";

export const SYNC_UPLOAD_TIMEOUT_MS = 30_000;

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = SYNC_UPLOAD_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      const err = new Error("sync-upload-timeout");
      err.name = "TimeoutError";
      reject(err);
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetch(input, { ...init, signal: controller.signal }), timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export interface SyncAuth {
  signature: string;
  message: string;
}

export async function publishVaultSync(
  payloadStr: string,
  address: string,
  auth: SyncAuth
): Promise<{ cid: string; updatedAt: number }> {
  const res = await fetchWithTimeout("/api/ipfs/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      encryptedPayload: payloadStr,
      walletAddress: address.toLowerCase(),
      signature: auth.signature,
      message: auth.message
    })
  });
  if (!res.ok) throw new Error(`sync-upload-failed-${res.status}`);
  const data = (await res.json()) as { cid: string; updatedAt: number };
  return { cid: data.cid, updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : Date.now() };
}

export async function fetchRemoteVaultCid(
  address: string,
  auth: SyncAuth
): Promise<{ cid: string | null; updatedAt: number | null }> {
  const params = new URLSearchParams({
    wallet: address.toLowerCase(),
    signature: auth.signature,
    message: auth.message
  });
  const res = await fetchWithTimeout(`/api/vault-cid?${params.toString()}`);
  if (res.status === 401) throw new Error("sync-auth-failed");
  if (!res.ok) throw new Error(`sync-cid-failed-${res.status}`);
  return (await res.json()) as { cid: string | null; updatedAt: number | null };
}

export async function downloadRemoteVault(cid: string): Promise<string> {
  return fetchVaultStorage(cid);
}