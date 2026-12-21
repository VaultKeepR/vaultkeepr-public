



export async function unpinCid(cid: string): Promise<void> {
  const apiUrl = process.env.IPFS_API_URL || "http://127.0.0.1:5001";
  try {
    const res = await fetch(`${apiUrl}/api/v0/pin/rm?arg=${encodeURIComponent(cid)}`, { method: "POST" });
    if (!res.ok) {
      const text = await res.text();
      console.warn("[ipfs] unpin failed for", cid.slice(0, 12) + "...", res.status, text.slice(0, 80));
    }
  } catch (e) {
    console.warn("[ipfs] unpin error for", cid.slice(0, 12) + "...", e instanceof Error ? e.message : e);
  }
}