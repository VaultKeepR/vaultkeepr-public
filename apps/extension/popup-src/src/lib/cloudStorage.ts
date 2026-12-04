






import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { fetchFromStorage, setIpfsGateways, setPersonalIpnsGateway, publishToNode, unpinFromNode } from "@vaultkeepr/ipfs";
import { sendMessage } from "./chromeMessaging";
import { PersonalNodeConfig, getPersonalNode } from "./personalNode";


setIpfsGateways(["https://ipfs.vaultkeepr.xyz/ipfs"]);

const API_BASE = "https://app.vaultkeepr.xyz";

export type ServerMode =
  | { mode: "managed" }
  | { mode: "personal"; node: PersonalNodeConfig };

/** Mode switch: empty « Nœud IPFS perso » setting = managed cloud (default, zero change). */
export async function getServerMode(): Promise<ServerMode> {
  const node = await getPersonalNode();
  if (node) {
    // Personal reads: node gateway first, public gateways (managed defaults) as fallback.
    setIpfsGateways([...(node.gatewayUrl ? [`${node.gatewayUrl}/ipfs`] : []), "https://ipfs.vaultkeepr.xyz/ipfs"]);
    if (node.gatewayUrl) setPersonalIpnsGateway(`${node.gatewayUrl}/ipns`);
    return { mode: "personal", node };
  }
  return { mode: "managed" };
}

// The owner proof for one request, signed now by the background with the account key. Null when the account is
// locked or the background refuses the action: nothing is sent without it.
async function requestOwnerProof(address: string, action: string): Promise<{signature: string; message: string} | null> {
  try {
    const r = await sendMessage<{ok?: boolean; signature?: string; message?: string}>({ type: "OWNER_PROOF", action, address });
    if (!r?.ok || !r.signature || !r.message) return null;
    return { signature: r.signature, message: r.message };
  } catch {
    return null;
  }
}

async function postJSON(
url: string,
bodyParams: any)
: Promise<{status: number;data: unknown;}> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyParams),
      signal: controller.signal
    });

    let data;
    const text = await response.text();
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }

    clearTimeout(timeoutId);
    return { status: response.status, data };
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new Error("API Timeout 60s");
    }
    throw err;
  }
}




async function uploadCloudFragment(
fragmentData: Uint8Array,
address: string)
: Promise<string> {
  const mode = await getServerMode();
  const hex = bytesToHex(fragmentData);
  // Personal mode: the fragment goes straight to the user's node. No account, no proof:
  // the node authenticates with its Bearer token. Fails loud, never falls back to managed.
  if (mode.mode === "personal") {
    return publishToNode(mode.node.rpcUrl, mode.node.token, hex);
  }
  const proof = await requestOwnerProof(address, "cloud-upload");
  if (!proof) {
    throw new Error("Upload fragment: clé du compte absente");
  }
  const url = `${API_BASE}/api/cloud/upload`;
  const body = {
    encryptedPayload: hex,
    walletAddress: address.toLowerCase(),
    signature: proof.signature,
    message: proof.message
  };

  const { status, data } = await postJSON(url, body);
  const result = data as {cid?: string;error?: string;};

  if (status < 200 || status >= 300) {
    throw new Error(result?.error || `Upload fragment: ${status}`);
  }
  const cid = result?.cid;
  if (!cid) throw new Error("Upload fragment: CID manquant");
  return cid;
}




export async function uploadCloudFragments(
fragments: Uint8Array[],
address: string,
onProgress?: (completed: number, total: number) => void)
: Promise<string[]> {
  const total = fragments.length;
  let completed = 0;

  const uploadPromises = fragments.map(async (fragment) => {
    const cid = await uploadCloudFragment(fragment, address);
    completed++;
    onProgress?.(completed, total);
    return cid;
  });

  return Promise.all(uploadPromises);
}





export async function downloadCloudFragments(
cids: string[],
onProgress?: (completed: number, total: number) => void,
walletAddress?: string)
: Promise<Uint8Array[]> {
  await getServerMode(); // applies personal-gateway-first read routing before fetching
  const total = cids.length;
  let completed = 0;

  const downloadPromises = cids.map(async (cid) => {
    const raw = await fetchFromStorage(cid, walletAddress);
    completed++;
    onProgress?.(completed, total);
    return hexToBytes(raw);
  });

  return Promise.all(downloadPromises);
}




export async function deleteCloudFragments(
cids: string[],
address: string)
: Promise<void> {
  if (!cids || cids.length === 0) return;

  const mode = await getServerMode();
  if (mode.mode === "personal") {
    // Personal mode: best-effort unpin on the node so repo gc can reclaim it.
    // Local delete proceeds regardless: the fragment only ever held encrypted data.
    for (const cid of cids) {
      if (cid.startsWith("s3_")) continue;
      try {
        await unpinFromNode(mode.node.rpcUrl, mode.node.token, cid);
      } catch {
        // unpinned elsewhere or already gone: nothing to do
      }
    }
    return;
  }

  const s3Cids = cids.filter((c) => c.startsWith("s3_"));
  const ipfsCids = cids.filter((c) => !c.startsWith("s3_"));


  if (s3Cids.length > 0) {
    const url = `${API_BASE}/api/cloud/delete`;
    const proof = await requestOwnerProof(address, "cloud-delete");
    if (!proof) throw new Error("Delete fragments: clé du compte absente");
    const body = {
      cids: s3Cids,
      walletAddress: address.toLowerCase(),
      signature: proof.signature,
      message: proof.message
    };
    await postJSON(url, body);
  }


  if (ipfsCids.length > 0) {
    const url = `${API_BASE}/api/ipfs/unpin`;
    const proof = await requestOwnerProof(address, "unpin");
    if (!proof) throw new Error("Delete fragments: clé du compte absente");
    const body = {
      cids: ipfsCids,
      walletAddress: address.toLowerCase(),
      signature: proof.signature,
      message: proof.message
    };
    await postJSON(url, body);
  }
}