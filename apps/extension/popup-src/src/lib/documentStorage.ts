


import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { fetchFromStorage, publishToNode } from "@vaultkeepr/ipfs";
import { getServerMode } from "./cloudStorage";

const API_BASE = "https://app.vaultkeepr.xyz";

async function postJSON(
url: string,
bodyParams: any)
: Promise<{status: number;data: unknown;}> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyParams)
    });

    let data;
    const text = await response.text();
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }

    return { status: response.status, data };
  } catch (err: any) {
    throw err;
  }
}




export async function uploadFragment(
fragmentData: Uint8Array,
address: string)
: Promise<string> {
  const mode = await getServerMode();
  const hex = bytesToHex(fragmentData);
  // Personal mode: straight to the user's node (no account server). Fails loud.
  if (mode.mode === "personal") {
    return publishToNode(mode.node.rpcUrl, mode.node.token, hex);
  }
  const url = `${API_BASE.replace(/\/$/, "")}/api/ipfs/upload`;
  const body = {
    encryptedPayload: hex,
    walletAddress: address.toLowerCase(),
    isDocumentFragment: true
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




export async function uploadDocumentFragments(
fragments: Uint8Array[],
address: string,
onProgress?: (current: number, total: number) => void)
: Promise<string[]> {
  const cids: string[] = [];

  for (let i = 0; i < fragments.length; i++) {
    onProgress?.(i + 1, fragments.length);
    const cid = await uploadFragment(fragments[i], address);
    cids.push(cid);
  }

  return cids;
}





async function downloadFragment(cid: string): Promise<Uint8Array> {
  const raw = await fetchFromStorage(cid);
  return hexToBytes(raw);
}




export async function downloadDocumentFragments(
cids: string[],
onProgress?: (current: number, total: number) => void)
: Promise<Uint8Array[]> {
  await getServerMode(); // applies personal-gateway-first read routing before fetching
  const fragments: Uint8Array[] = [];

  for (let i = 0; i < cids.length; i++) {
    onProgress?.(i + 1, cids.length);
    const fragment = await downloadFragment(cids[i]);
    fragments.push(fragment);
  }

  return fragments;
}