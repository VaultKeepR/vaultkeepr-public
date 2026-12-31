import {
  addCloudFile,
  autoDetectFolder,
  checkCloudQuota,
  decryptCloudFile,
  encryptCloudFile,
  removeCloudFile,
  validateCloudFile
} from "@vaultkeepr/cloud/dist/index.mjs";
import {
  bytesToHex,
  generateDocumentId,
  hexToBytes,
  type CloudFile,
  type CloudFileCategory,
  type Vault
} from "@vaultkeepr/core";
import {
  cloudDeleteMessage,
  cloudUploadMessage,
  deleteCloudFragment,
  downloadCloudFragment,
  uploadCloudFragment,
  type CloudAuth
} from "./cloudFilesClient";
import { logger } from "@vaultkeepr/logger";

export interface CloudUploadOptions {
  folder?: string;
  vault?: Vault;
  quotaUsedBytes?: number;
  maxQuotaBytes?: number;
}

export async function signCloudAuth(
  account: { signMessage: (args: { message: string }) => Promise<string> },
  address: string,
  kind: "upload" | "delete",
  cids: string[] = []
): Promise<CloudAuth> {
  const message = kind === "upload" ? cloudUploadMessage(address) : cloudDeleteMessage(address, cids);
  const signature = await account.signMessage({ message });
  return { signature, message };
}

export interface CloudUploadResult {
  file: CloudFile;
  vault?: Vault;
}

export async function encryptAndUploadCloudFile(
  data: Uint8Array,
  fileName: string,
  mimeType: string,
  masterKey: Uint8Array,
  address: string,
  opts?: CloudUploadOptions & { auth: CloudAuth }
): Promise<CloudUploadResult> {
  const validation = await validateCloudFile({ fileName, fileSize: data.length, mimeType, data });
  if (!validation.valid) {
    throw new Error(`cloud-file-invalid-${validation.error ?? "unknown"}`);
  }

  const usedBytes = opts?.quotaUsedBytes ?? opts?.vault?.cloudQuotaUsed ?? 0;
  const maxQuotaBytes = opts?.maxQuotaBytes ?? Number.POSITIVE_INFINITY;
  if (!checkCloudQuota(usedBytes, data.length, maxQuotaBytes)) {
    throw new Error("cloud-quota-exceeded");
  }

  if (!opts?.auth) {
    throw new Error("cloud-auth-required");
  }

  const encrypted = await encryptCloudFile(data, masterKey);
  const cids: string[] = [];
  for (const fragment of encrypted.fragments) {
    const uploaded = await uploadCloudFragment(bytesToHex(fragment), address, opts.auth);
    cids.push(uploaded.cid);
  }

  const file: CloudFile = {
    id: generateDocumentId(),
    category: (validation.category ?? "document") as CloudFileCategory,
    fileName,
    folder: opts?.folder ?? autoDetectFolder(mimeType),
    fragments: cids,
    nonce: encrypted.nonce,
    originalSize: data.length,
    mimeType,
    fragmentCount: encrypted.fragmentCount,
    contentHash: encrypted.contentHash,
    wrappedKey: encrypted.wrappedKey,
    addedAt: new Date().toISOString()
  };

  if (opts?.vault === undefined) {
    return { file };
  }
  return { file, vault: addCloudFile(opts.vault, file) };
}

export async function downloadAndDecryptCloudFile(
  file: CloudFile,
  masterKey: Uint8Array,
  address: string
): Promise<Uint8Array> {
  const fragments: Uint8Array[] = [];
  for (const cid of file.fragments) {
    fragments.push(hexToBytes(await downloadCloudFragment(cid, address)));
  }
  return decryptCloudFile(fragments, file.nonce, masterKey, file.wrappedKey);
}

export async function deleteCloudFileRemote(
  file: CloudFile,
  address: string,
  sign: (cids: string[]) => Promise<CloudAuth>
): Promise<void> {
  for (const cid of file.fragments) {
    const auth = await sign([cid]);
    await deleteCloudFragment(cid, address, auth).catch((e) => { logger.warn("[web] cloud fragment delete failed:", (e as Error)?.message); return undefined; });
  }
}

export async function deleteCloudFileAndDetach(
  vault: Vault,
  file: CloudFile,
  address: string,
  sign: (cids: string[]) => Promise<CloudAuth>
): Promise<Vault> {
  await deleteCloudFileRemote(file, address, sign);
  return removeCloudFile(vault, file.id);
}
