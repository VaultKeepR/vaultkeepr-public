


import { isIpfsCid } from "@vaultkeepr/ipfs";
import { sanitizeLogText } from "./log-sanitize";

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
      const text = await res.text();
      console.warn("[ipfs] unpin failed for", validCid.slice(0, 12) + "...", res.status, sanitizeLogText(text, 80));
    }
  } catch (e) {
    console.warn("[ipfs] unpin error for", validCid.slice(0, 12) + "...", sanitizeLogText(e instanceof Error ? e.message : e, 200));
  }
}