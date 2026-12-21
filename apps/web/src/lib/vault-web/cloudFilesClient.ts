export interface CloudAuth {
  signature: string;
  message: string;
}

export function cloudUploadMessage(walletAddress: string): string {
  return `VaultKeepR Cloud Upload:${walletAddress.trim().toLowerCase()}`;
}

export function cloudDeleteMessage(walletAddress: string, cids: string[]): string {
  const sorted = cids.map((c) => c.trim()).sort().join(",");
  return `VaultKeepR Cloud Delete:${walletAddress.trim().toLowerCase()}:${sorted}`;
}

export async function uploadCloudFragment(
  fragmentHex: string,
  address: string,
  auth: CloudAuth
): Promise<{ cid: string; updatedAt: number }> {
  const res = await fetch("/api/cloud/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      encryptedPayload: fragmentHex,
      walletAddress: address.toLowerCase(),
      signature: auth.signature,
      message: auth.message
    })
  });
  if (!res.ok) throw new Error(`cloud-upload-failed-${res.status}`);
  const data = (await res.json()) as { cid: string; updatedAt: number };
  return { cid: data.cid, updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : Date.now() };
}

export async function downloadCloudFragment(cid: string, address?: string): Promise<string> {
  const params = new URLSearchParams({ cid });
  if (address) params.set("wallet", address.toLowerCase());
  const res = await fetch(`/api/cloud/download?${params.toString()}`);
  if (!res.ok) throw new Error(`cloud-download-failed-${res.status}`);
  return res.text();
}

export async function deleteCloudFragment(cid: string, address: string, auth: CloudAuth): Promise<void> {
  const res = await fetch("/api/cloud/delete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      cids: [cid],
      walletAddress: address.toLowerCase(),
      signature: auth.signature,
      message: auth.message
    })
  });
  if (!res.ok) throw new Error(`cloud-delete-failed-${res.status}`);
}
