












const PINATA_API = "https://api.pinata.cloud";

function getJwt(): string | null {
  return process.env.PINATA_JWT || null;
}





export async function pinataPinByHash(cid: string, name?: string): Promise<void> {
  const jwt = getJwt();
  if (!jwt) return;

  try {
    const res = await fetch(`${PINATA_API}/pinning/pinByHash`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`
      },
      body: JSON.stringify({
        hashToPin: cid,
        pinataMetadata: {
          name: name || `vaultkeepr-${cid.slice(0, 8)}`
        }
      })
    });

    if (!res.ok) {
      const text = await res.text();
      console.warn("[pinata] pin failed for", cid.slice(0, 12) + "...", res.status, text.slice(0, 120));
    }
  } catch (e) {
    console.warn("[pinata] pin error for", cid.slice(0, 12) + "...", e instanceof Error ? e.message : e);
  }
}





export async function pinataUnpin(cid: string): Promise<void> {
  const jwt = getJwt();
  if (!jwt) return;

  try {
    const res = await fetch(`${PINATA_API}/pinning/unpin/${cid}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${jwt}`
      }
    });

    if (!res.ok && res.status !== 404) {
      const text = await res.text();
      console.warn("[pinata] unpin failed for", cid.slice(0, 12) + "...", res.status, text.slice(0, 120));
    }
  } catch (e) {
    console.warn("[pinata] unpin error for", cid.slice(0, 12) + "...", e instanceof Error ? e.message : e);
  }
}