import {
  createSecureShare,
  decryptSecureShare,
  generateSharePin } from
"@vaultkeepr/core";
import { resolveCloudFileKeyHex } from "./cloud-crypto";
import type { CloudFile } from "./cloud-types";





export interface CloudSharePayload {
  version: 1;
  type: "cloud_file";


  fileName: string;
  mimeType: string;
  originalSize: number;
  contentHash: string;


  fragments: string[];
  nonce: string;







  /**
   * Per-file content key (hex). Read it with decryptCloudFileWithKey; it is not
   * the vault master key hash.
   */
  encryptionKeyHex: string;





  ownerWallet?: string;


  message?: string;
  senderLabel?: string;
  createdAt: number;
}




export interface CloudShareOptions {
  ttl: "1h" | "24h" | "7d" | "evergreen";
  isPublic: boolean;
  maxViews?: number;
  senderLabel?: string;
  message?: string;
}









/**
 * Builds a cloud share. `masterKeyHex` is used only to unwrap the file's own
 * key (`file.wrappedKey`); the master key hash is never written into the
 * payload. The recipient receives the per-file key in `encryptionKeyHex`, so a
 * share can decrypt that one file only. Files uploaded before per-file keys
 * throw CloudFileKeyMigrationRequiredError instead of leaking the master key.
 */
export function createCloudSharePayload(
file: CloudFile,
isPublic: boolean,
masterKeyHex: string,
ownerWallet?: string)
{
  const fileKeyHex = resolveCloudFileKeyHex(file, masterKeyHex);
  const pin = isPublic ? "" : generateSharePin();

  const payload: CloudSharePayload = {
    version: 1,
    type: "cloud_file",
    fileName: file.fileName,
    mimeType: file.mimeType,
    originalSize: file.originalSize,
    contentHash: file.contentHash || "",
    fragments: file.fragments,
    nonce: file.nonce,
    encryptionKeyHex: fileKeyHex,
    ownerWallet: ownerWallet || "",
    createdAt: Date.now()
  };

  const res = createSecureShare(payload, pin);

  return {
    payload: res.encryptedBlob,
    shareKey: res.privateKeyHex,
    pin: isPublic ? undefined : pin,
    id: res.shareId,
    pinHash: res.apiPinHash
  };
}




export async function createCloudShare(
file: CloudFile,
options: CloudShareOptions,
masterKeyHex: string,
customPin?: string,
ownerWallet?: string)
{
  const fileKeyHex = resolveCloudFileKeyHex(file, masterKeyHex);
  const pin = options.isPublic ? "" : customPin || generateSharePin();

  const payload: CloudSharePayload = {
    version: 1,
    type: "cloud_file",
    fileName: file.fileName,
    mimeType: file.mimeType,
    originalSize: file.originalSize,
    contentHash: file.contentHash,
    fragments: file.fragments,
    nonce: file.nonce,
    encryptionKeyHex: fileKeyHex,
    ownerWallet: ownerWallet && ownerWallet.trim() !== "" ? ownerWallet.trim().toLowerCase() : undefined,
    message: options.message,
    senderLabel: options.senderLabel,
    createdAt: Date.now()
  };




  return createSecureShare(payload, pin);
}





export function decryptCloudShare(
blobHex: string,
keyHex: string,
pin: string = "")
: CloudSharePayload {
  const payload = decryptSecureShare(blobHex, keyHex, pin);

  if (payload.type !== "cloud_file") {
    throw new Error("INVALID_SHARE_TYPE");
  }

  return payload as unknown as CloudSharePayload;
}






export function buildCloudShareUrl(shareId: string, keyHex: string): string {
  const baseUrl = "https://cloud.vaultkeepr.xyz";
  return `${baseUrl}/s/${shareId}#${keyHex}`;
}