


import { isIpfsCid } from "@vaultkeepr/ipfs";

export async function unpinCid(cid: string): Promise<void> {
  const apiUrl = process.env.IPFS_API_URL || "http://127.0.0.1:5001";
  if (typeof cid !== "string" || !isIpfsCid(cid)) {
    console.warn("[ipfs] unpin skipped: invalid CID");
    return;
  }
  const validCid = cid.trim();
  try {
    const res = await fetch(`${apiUrl}/api/v0/pin/rm?arg=${encodeURIComponent(validCid)}`, { method: "POST", redirect: "error" });
    if (!res.ok) {
      await res.text().catch(() => "");
      console.warn("[ipfs] unpin failed:", res.status);
    }
  } catch {
    console.warn("[ipfs] unpin error");
  }
}