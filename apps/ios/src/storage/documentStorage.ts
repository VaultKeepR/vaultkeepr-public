





import { fetchFromStorage, publishToNode } from "@vaultkeepr/ipfs";
import { Buffer } from "buffer";
import { ownerProofOrNull } from "../sync/ownerProof";
import { getPersonalNode, applyPersonalReadGateways } from "./personalNode";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz";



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






export async function uploadFragment(
fragmentData: Uint8Array,
address: string)
: Promise<string> {
  // Personal mode: straight to the user's node (Bearer auth), no managed proof, fails loud — never falls back.
  const personal = await getPersonalNode();
  if (personal) return publishToNode(personal.rpcUrl, personal.token, Buffer.from(fragmentData).toString("hex"));
  // The fragment upload proves the owner with a signature made now.
  const proof = await ownerProofOrNull(address, "upload");
  if (!proof) {
    throw new Error("Upload fragment: clé du compte absente");
  }
  const hex = Buffer.from(fragmentData).toString("hex");
  const url = `${API_BASE.replace(/\/$/, "")}/api/ipfs/upload`;
  const body = {
    encryptedPayload: hex,
    walletAddress: address.toLowerCase(),
    isDocumentFragment: true,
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
  await applyPersonalReadGateways();
  const raw = await fetchFromStorage(cid);

  return new Uint8Array(Buffer.from(raw, "hex"));
}








export async function downloadDocumentFragments(
cids: string[],
onProgress?: (current: number, total: number) => void)
: Promise<Uint8Array[]> {
  const fragments: Uint8Array[] = [];

  for (let i = 0; i < cids.length; i++) {
    onProgress?.(i + 1, cids.length);
    const fragment = await downloadFragment(cids[i]);
    fragments.push(fragment);
  }

  return fragments;
}