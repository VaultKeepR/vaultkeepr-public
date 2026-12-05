










import { describe, it, expect } from "vitest";
import { computeSyncSnapshot } from "./syncSnapshot";
import type { Vault, VaultEntry, SecureDocument, CloudFile } from "@vaultkeepr/core";

function makeEntry(over: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: "e1",
    url: "https://example.com",
    username: "user",
    password: "p",
    modifiedAt: 1000,
    ...over
  };
}

function makeVault(over: Partial<Vault> = {}): Vault {
  return {
    version: 4,
    createdAt: "2026-01-01T00:00:00Z",
    entries: [],
    folders: [],
    ...over
  };
}

describe("computeSyncSnapshot", () => {
  it("is stable for identical vaults (different field order)", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "a" }), makeEntry({ id: "b" })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "b" }), makeEntry({ id: "a" })] });
    expect(computeSyncSnapshot(v1)).toBe(computeSyncSnapshot(v2));
  });

  it("changes when an entry field is modified (without modifiedAt bump)", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "e1", password: "old" })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "e1", password: "new", modifiedAt: 1000 })] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("changes when an entry's notes is modified", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "e1", notes: "old" })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "e1", notes: "new" })] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("changes when document content is modified (label)", () => {
    const doc1: SecureDocument = {
      id: "d1", type: "cni", label: "old", fragments: [], nonce: "n",
      blurredThumbnail: "t", originalSize: 0, mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z"
    };
    const doc2: SecureDocument = { ...doc1, label: "new" };
    const v1 = makeVault({ documents: [doc1] });
    const v2 = makeVault({ documents: [doc2] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("changes when document content is modified (blurredThumbnail)", () => {
    const doc1: SecureDocument = {
      id: "d1", type: "cni", label: "l", fragments: [], nonce: "n",
      blurredThumbnail: "thumb-old", originalSize: 0, mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z"
    };
    const doc2: SecureDocument = { ...doc1, blurredThumbnail: "thumb-new" };
    const v1 = makeVault({ documents: [doc1] });
    const v2 = makeVault({ documents: [doc2] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("changes when cloudFile content is modified (description)", () => {
    const cf1: CloudFile = {
      id: "f1", category: "document", fileName: "x.pdf", description: "old",
      fragments: [], nonce: "n", originalSize: 0, mimeType: "application/pdf",
      fragmentCount: 0, contentHash: "h", addedAt: "2026-01-01T00:00:00Z"
    };
    const cf2: CloudFile = { ...cf1, description: "new" };
    const v1 = makeVault({ cloudFiles: [cf1] });
    const v2 = makeVault({ cloudFiles: [cf2] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("ignores useCount changes (volatile per-device stat)", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "e1", useCount: 5 })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "e1", useCount: 100 })] });

    expect(computeSyncSnapshot(v1)).toBe(computeSyncSnapshot(v2));
  });

  it("ignores lastUsedAt changes (volatile per-device stat)", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "e1", lastUsedAt: 1000 })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "e1", lastUsedAt: 2000 })] });
    expect(computeSyncSnapshot(v1)).toBe(computeSyncSnapshot(v2));
  });

  it("detects entry addition (new id)", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "e1" })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "e1" }), makeEntry({ id: "e2" })] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("detects entry removal", () => {
    const v1 = makeVault({ entries: [makeEntry({ id: "e1" }), makeEntry({ id: "e2" })] });
    const v2 = makeVault({ entries: [makeEntry({ id: "e1" })] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });

  it("is stable for empty vault", () => {
    const v = makeVault();
    expect(computeSyncSnapshot(v)).toBe(computeSyncSnapshot(v));
  });

  it("document addition detected even if vault has no entries", () => {
    const doc: SecureDocument = {
      id: "d1", type: "cni", label: "l", fragments: [], nonce: "n",
      blurredThumbnail: "t", originalSize: 0, mimeType: "image/jpeg",
      addedAt: "2026-01-01T00:00:00Z"
    };
    const v1 = makeVault();
    const v2 = makeVault({ documents: [doc] });
    expect(computeSyncSnapshot(v1)).not.toBe(computeSyncSnapshot(v2));
  });
});