import { describe, expect, it } from "vitest";
import { createSecureShare, encryptAndFragmentDocument, reassembleAndDecryptDocument } from "@vaultkeepr/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { decryptCloudFile, decryptCloudFileWithKey, encryptCloudFile } from "./cloud-crypto";
import {
  createCloudShare,
  createCloudSharePayload,
  decryptCloudShare
} from "./cloud-sharing";
import type { CloudFile } from "./cloud-types";

const MASTER_PASSWORD = "correct horse battery staple";
const masterKey = sha256(utf8ToBytes(MASTER_PASSWORD));
const masterKeyHex = bytesToHex(masterKey);

async function buildCloudFile(id: string): Promise<{ file: CloudFile; fragments: Uint8Array[]; nonce: string }> {
  const enc = await encryptCloudFile(utf8ToBytes(`payload-of-${id}`), masterKey);
  return {
    fragments: enc.fragments,
    nonce: enc.nonce,
    file: {
      id,
      category: "document",
      fileName: `${id}.txt`,
      fragments: enc.fragments.map((_, i) => `cid-${id}-${i}`),
      nonce: enc.nonce,
      originalSize: 12,
      mimeType: "text/plain",
      fragmentCount: enc.fragmentCount,
      contentHash: enc.contentHash,
      wrappedKey: enc.wrappedKey,
      addedAt: new Date().toISOString()
    }
  };
}

describe("cloud share key scope", () => {
  it("never carries the master key hash, even for a public share", async () => {
    const { file } = await buildCloudFile("file-a");
    const share = await createCloudShare(file, { ttl: "24h", isPublic: true }, masterKeyHex);
    const payload = decryptCloudShare(share.encryptedBlob, share.privateKeyHex, share.pin);
    expect(payload.encryptionKeyHex).not.toBe(masterKeyHex);
    expect(payload.encryptionKeyHex).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives the recipient a key that opens that file only", async () => {
    const a = await buildCloudFile("file-a");
    const b = await buildCloudFile("file-b");
    const share = await createCloudShare(a.file, { ttl: "24h", isPublic: false }, masterKeyHex, "246810");
    const payload = decryptCloudShare(share.encryptedBlob, share.privateKeyHex, share.pin);
    const key = hexToBytes(payload.encryptionKeyHex);

    const opened = await decryptCloudFileWithKey(a.fragments, a.nonce, key);
    expect(new TextDecoder().decode(opened)).toBe("payload-of-file-a");
    await expect(decryptCloudFileWithKey(b.fragments, b.nonce, key)).rejects.toThrow();
  });

  it("applies to the sync payload builder used by iOS and Android", async () => {
    const { file } = await buildCloudFile("file-a");
    const share = createCloudSharePayload(file, true, masterKeyHex);
    const payload = decryptCloudShare(share.payload, share.shareKey, "");
    expect(payload.encryptionKeyHex).not.toBe(masterKeyHex);
  });

  it("refuses a legacy file instead of falling back to the master key", async () => {
    const { file } = await buildCloudFile("legacy");
    const legacy: CloudFile = { ...file };
    delete legacy.wrappedKey;
    expect(() => createCloudSharePayload(legacy, true, masterKeyHex)).toThrow(
      /CLOUD_FILE_KEY_MIGRATION_REQUIRED/
    );
  });

  it("keeps legacy files readable by their owner", async () => {
    const plaintext = utf8ToBytes("legacy-owner-file");
    const enc = await encryptAndFragmentDocument(plaintext, masterKey, 4);
    const opened = await decryptCloudFile(enc.fragments, enc.nonce, masterKey);
    expect(new TextDecoder().decode(opened)).toBe("legacy-owner-file");
  });

  it("keeps existing share links opening while their key stays scoped to the link", async () => {
    const a = await buildCloudFile("file-a");
    const b = await buildCloudFile("file-b");
    const share = await createCloudShare(a.file, { ttl: "24h", isPublic: true }, masterKeyHex);
    const payload = decryptCloudShare(share.encryptedBlob, share.privateKeyHex, share.pin);
    const recipientKey = hexToBytes(payload.encryptionKeyHex);
    await expect(decryptCloudFileWithKey(b.fragments, b.nonce, recipientKey)).rejects.toThrow();
    const opened = await decryptCloudFileWithKey(a.fragments, a.nonce, recipientKey);
    expect(new TextDecoder().decode(opened)).toBe("payload-of-file-a");
  });

  it("still opens a legacy share blob whose payload key is the master key", async () => {
    const plaintext = utf8ToBytes("legacy-share");
    const enc = await encryptAndFragmentDocument(plaintext, masterKey, 4);
    const legacyShare = createSecureShare({
      version: 1,
      type: "cloud_file",
      fileName: "legacy.txt",
      mimeType: "text/plain",
      originalSize: plaintext.length,
      contentHash: "",
      fragments: enc.fragments.map((_, i) => `legacy-${i}`),
      nonce: enc.nonce,
      encryptionKeyHex: masterKeyHex,
      createdAt: Date.now()
    } as any, "");
    const payload = decryptCloudShare(legacyShare.encryptedBlob, legacyShare.privateKeyHex, "");
    const opened = await decryptCloudFileWithKey(
      enc.fragments,
      payload.nonce,
      hexToBytes(payload.encryptionKeyHex)
    );
    expect(new TextDecoder().decode(opened)).toBe("legacy-share");
    const direct = await reassembleAndDecryptDocument(enc.fragments, enc.nonce, masterKey);
    expect(new TextDecoder().decode(direct)).toBe("legacy-share");
  });
});
