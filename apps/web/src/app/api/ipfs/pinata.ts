












import { isIpfsCid } from "@vaultkeepr/ipfs";

const PINATA_API = "https://api.pinata.cloud";

function getJwt(): string | null {
  return process.env.PINATA_JWT || null;
}

function normalizePinataCid(cid: string): string | null {
  if (typeof cid !== "string") return null;
  const value = cid.trim();
  return isIpfsCid(value) ? value : null;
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
      await res.text().catch(() => "");
      console.warn("[pinata] pin failed:", res.status);
    }
  } catch {
    console.warn("[pinata] pin error");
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
      await res.text().catch(() => "");
      console.warn("[pinata] unpin failed:", res.status);
    }
  } catch {
    console.warn("[pinata] unpin error");
  }
}