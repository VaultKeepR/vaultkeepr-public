import {
  buildCloudShareUrl,
  createCloudShare,
  decryptCloudFile,
  decryptCloudShare,
  type CloudShareOptions
} from "@vaultkeepr/cloud/dist/index.mjs";
import { computeApiPinHash, hexToBytes, ttlToMs, type CloudFile } from "@vaultkeepr/core";
import { downloadCloudFragment } from "./cloudFilesClient";

export type CreateShareOptions = CloudShareOptions;
export type ShareTtl = CreateShareOptions["ttl"];

const EVERGREEN_SERVER_TTL_MS = 100 * 365 * 24 * 60 * 60 * 1000;
const SHARE_RECORDS_KEY = "vk-share-records";

export interface CreateShareResult {
  url: string;
  shareId: string;
  expiresAt: number;
  pin: string;
}

export interface ShareMeta {
  id: string;
  expiresAt: number;
  maxViews: number;
  viewCount: number;
  createdAt: number;
}

export interface ReceiveShareResult {
  fileName: string;
  mimeType: string;
  data: Uint8Array;
}

export interface ShareRecord {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  expiresAt: number;
  isPublic: boolean;
  maxViews: number;
  ownerAddress?: string;
  /** Proves we created the share when revoking it. Never put in the URL. */
  deleteToken?: string;
  createdAt: number;
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function shareTtlToExpiresAt(ttl: ShareTtl): number {
  if (ttl === "evergreen") return 0;
  return Date.now() + ttlToMs(ttl);
}

export async function createShare(
  file: CloudFile,
  masterKeyHex: string,
  options: CreateShareOptions,
  pin?: string,
  address?: string
): Promise<CreateShareResult> {
  const created = await createCloudShare(file, options, masterKeyHex, pin, address);
  const expiresAt = shareTtlToExpiresAt(options.ttl);
  const deleteToken = randomToken();
  const response = await fetch("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: created.shareId,
      blob: created.encryptedBlob,
      expiresAt: expiresAt === 0 ? Date.now() + EVERGREEN_SERVER_TTL_MS : expiresAt,
      maxViews: options.maxViews ?? 0,
      pinHash: created.apiPinHash,
      deleteToken
    })
  });
  if (!response.ok) throw new Error(`share-create-failed-${response.status}`);
  const url = buildCloudShareUrl(created.shareId, created.privateKeyHex);
  upsertShareRecord({
    id: created.shareId,
    fileName: file.fileName,
    mimeType: file.mimeType,
    size: file.originalSize,
    expiresAt,
    isPublic: options.isPublic,
    maxViews: options.maxViews ?? 0,
    ownerAddress: address ? address.toLowerCase() : undefined,
    deleteToken,
    createdAt: Date.now()
  });
  return { url, shareId: created.shareId, expiresAt, pin: created.pin };
}

export async function fetchShareMeta(shareId: string): Promise<ShareMeta> {
  const response = await fetch(`/api/share/${encodeURIComponent(shareId)}`);
  if (!response.ok) throw new Error(`share-meta-failed-${response.status}`);
  return (await response.json()) as ShareMeta;
}

export async function receiveShare(
  shareId: string,
  keyHex: string,
  pin: string | null
): Promise<ReceiveShareResult> {
  const pinValue = pin ?? "";
  const response = await fetch(`/api/share/${encodeURIComponent(shareId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pinHash: computeApiPinHash(pinValue, keyHex) })
  });
  if (!response.ok) throw new Error(`share-download-failed-${response.status}`);
  const { blob } = (await response.json()) as { blob: string };
  const payload = decryptCloudShare(blob, keyHex, pinValue);
  const fragments: Uint8Array[] = [];
  for (const cid of payload.fragments) {
    fragments.push(hexToBytes(await downloadCloudFragment(cid, payload.ownerWallet || undefined)));
  }
  const data = await decryptCloudFile(fragments, payload.nonce, hexToBytes(payload.encryptionKeyHex));
  return { fileName: payload.fileName, mimeType: payload.mimeType, data };
}

export async function revokeShare(shareId: string): Promise<void> {
  const deleteToken = readShareRecords().find((record) => record.id === shareId)?.deleteToken;
  const response = await fetch(`/api/share/${encodeURIComponent(shareId)}`, {
    method: "DELETE",
    headers: deleteToken ? { "x-delete-token": deleteToken } : undefined
  });
  if (!response.ok) throw new Error(`share-revoke-failed-${response.status}`);
  removeShareRecord(shareId);
}

function readShareRecords(): ShareRecord[] {
  try {
    const raw = globalThis.localStorage.getItem(SHARE_RECORDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ShareRecord =>
        typeof (item as Partial<ShareRecord> | null)?.id === "string" &&
        typeof (item as Partial<ShareRecord> | null)?.fileName === "string"
    );
  } catch {
    return [];
  }
}

function writeShareRecords(records: ShareRecord[]): void {
  globalThis.localStorage.setItem(SHARE_RECORDS_KEY, JSON.stringify(records));
}

export function upsertShareRecord(record: ShareRecord): void {
  const records = readShareRecords().filter((existing) => existing.id !== record.id);
  records.push(record);
  writeShareRecords(records);
}

export function listShareRecords(): ShareRecord[] {
  return readShareRecords();
}

export function removeShareRecord(shareId: string): void {
  writeShareRecords(readShareRecords().filter((existing) => existing.id !== shareId));
}
