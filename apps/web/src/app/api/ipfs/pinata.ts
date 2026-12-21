












import { isIpfsCid } from "@vaultkeepr/ipfs";
import { sanitizeLogText } from "./log-sanitize";

const PINATA_API = "https://api.pinata.cloud";

function getJwt(): string | null {
  return process.env.PINATA_JWT || null;
}

function normalizePinataCid(cid: string): string | null {
  if (typeof cid !== "string") return null;
  const value = cid.trim();
  return isIpfsCid(value) ? value : null;
}

function safeLog(value: unknown, max = 120): string {
  return sanitizeLogText(value, max);
}





export async function pinataPinByHash(cid: string, name?: string): Promise<void> {
  const jwt = getJwt();
  if (!jwt) return;
  const validCid = normalizePinataCid(cid);
  if (!validCid) {
    console.warn("[pinata] pin skipped: invalid CID");
    return;
  }

  try {
    const res = await fetch(`${PINATA_API}/pinning/pinByHash`, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`
      },
      body: JSON.stringify({
        hashToPin: validCid,
        pinataMetadata: {
          name: name || `vaultkeepr-${validCid.slice(0, 8)}`
        }
      })
    });

    if (!res.ok) {
      const text = await res.text();
      console.warn("[pinata] pin failed for", validCid.slice(0, 12) + "...", res.status, safeLog(text));
    }
  } catch (e) {
    console.warn("[pinata] pin error for", validCid.slice(0, 12) + "...", safeLog(e instanceof Error ? e.message : e));
  }
}





export async function pinataUnpin(cid: string): Promise<void> {
  const jwt = getJwt();
  if (!jwt) return;
  const validCid = normalizePinataCid(cid);
  if (!validCid) {
    console.warn("[pinata] unpin skipped: invalid CID");
    return;
  }

  try {
    const res = await fetch(`${PINATA_API}/pinning/unpin/${encodeURIComponent(validCid)}`, {
      method: "DELETE",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${jwt}`
      }
    });

    if (!res.ok && res.status !== 404) {
      const text = await res.text();
      console.warn("[pinata] unpin failed for", validCid.slice(0, 12) + "...", res.status, safeLog(text));
    }
  } catch (e) {
    console.warn("[pinata] unpin error for", validCid.slice(0, 12) + "...", safeLog(e instanceof Error ? e.message : e));
  }
}