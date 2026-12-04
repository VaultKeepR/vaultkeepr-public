





import { fetchFromStorage, publishToNode } from "@vaultkeepr/ipfs";
import { Buffer } from "buffer";
import { ownerProofOrNull } from "../sync/ownerProof";
import { getPersonalNode, applyPersonalReadGateways } from "./personalNode";

import { logger } from "@vaultkeepr/logger";
const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz";



function postJSON(url: string, bodyParams: any): Promise<{status: number;data: unknown;}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const timeout = setTimeout(() => {
      xhr.abort();
      reject(new Error("Timeout 60s"));
    }, 60000);
    xhr.onload = () => {
      logger.debug(`[DEBUG-Storage] E. xhr.onload déclenché avec status ${xhr.status}`);
      clearTimeout(timeout);
      let data: unknown;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        data = { error: xhr.responseText };
      }
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = (e) => {
      logger.debug(`[DEBUG-Storage] E. xhr.onerror déclenché !`, e);
      clearTimeout(timeout);
      reject(new Error("XHR network error"));
    };
    xhr.ontimeout = () => {
      clearTimeout(timeout);
      reject(new Error("XHR timeout"));
    };
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.timeout = 60000;
    const jsonStr = JSON.stringify(bodyParams);
    logger.debug(`[DEBUG-Storage] C.1 JSON.stringify effectué (${jsonStr.length} chars). Send en cours...`);
    xhr.send(jsonStr);
    logger.debug(`[DEBUG-Storage] C.2 xhr.send() passé avec succès ! (Thread non bloqué)`);
  });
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
  logger.debug("[DEBUG-Storage] A. Paramètres reçus, Buffer.from() en cours...");
  const hex = Buffer.from(fragmentData).toString("hex");
  const url = `${API_BASE.replace(/\/$/, "")}/api/ipfs/upload`;
  logger.debug(`[DEBUG-Storage] B. Buffer converti (taille hex: ${hex.length}), url: ${url}`);
  const body = {
    encryptedPayload: hex,
    walletAddress: address.toLowerCase(),
    isDocumentFragment: true,
    signature: proof.signature,
    message: proof.message
  };

  logger.debug(`[DEBUG-Storage] C. Début postWithXHR...`);
  const { status, data } = await postJSON(url, body);
  logger.debug(`[DEBUG-Storage] D. Fin postWithXHR. Status: ${status}`);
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







export async function unpinDocumentFragments(cids: string[], address: string): Promise<void> {
  const ipfsCids = cids.filter((cid) => !cid.startsWith("local-") && cid.length > 20);
  if (!ipfsCids.length) return;

  try {
    // The unpin proves the owner with a signature made now (action 'unpin').
    const proof = await ownerProofOrNull(address, "unpin");
    if (!proof) {
      logger.warn("[documentStorage] Impossible d'unpin (clé du compte absente)");
      return;
    }

    const url = `${API_BASE.replace(/\/$/, "")}/api/ipfs/unpin`;
    const body = {
      cids: ipfsCids,
      walletAddress: address,
      signature: proof.signature,
      message: proof.message
    };

    logger.debug(`[DEBUG-Storage] Lancement unpin pour ${cids.length} CIDs...`);

    postJSON(url, body).catch((e) => logger.warn("[documentStorage] Erreur remote unpin:", e));
  } catch (e) {
    logger.warn("[documentStorage] Exception locale unpin:", e);
  }
}