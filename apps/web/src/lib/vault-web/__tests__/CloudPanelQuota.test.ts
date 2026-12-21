import { describe, expect, it } from "vitest";
import {
  addCloudFile,
  CLOUD_MAX_TOTAL_QUOTA_FREE,
  CLOUD_MAX_TOTAL_QUOTA_PRO
} from "@vaultkeepr/cloud/dist/index.mjs";
import { createEmptyVault, type CloudFile, type Vault } from "@vaultkeepr/core";
import {
  canAcceptCloudFile,
  computeCloudQuotaUsed,
  formatCloudBytes,
  isCloudPreviewable,
  resolveCloudMaxQuotaBytes
} from "@/app/vault/screens/CloudPanel";

function makeFile(id: string, originalSize: number): CloudFile {
  return {
    id,
    category: "document",
    fileName: `${id}.txt`,
    fragments: ["cid-1"],
    nonce: "a".repeat(48),
    originalSize,
    mimeType: "text/plain",
    fragmentCount: 1,
    contentHash: "hash",
    addedAt: new Date(0).toISOString()
  };
}

function buildVault(sizes: number[]): Vault {
  let vault = createEmptyVault();
  sizes.forEach((size, index) => {
    vault = addCloudFile(vault, makeFile(`file-${index}`, size));
  });
  return vault;
}

describe("computeCloudQuotaUsed", () => {
  it("returns the maintained cloudQuotaUsed from addCloudFile", () => {
    expect(computeCloudQuotaUsed(buildVault([100, 250]))).toBe(350);
  });

  it("falls back to summing originalSize when cloudQuotaUsed is absent", () => {
    const vault = { ...buildVault([100, 250]), cloudQuotaUsed: undefined };
    expect(computeCloudQuotaUsed(vault)).toBe(350);
  });

  it("returns 0 for an empty vault", () => {
    expect(computeCloudQuotaUsed(createEmptyVault())).toBe(0);
  });
});

describe("resolveCloudMaxQuotaBytes", () => {
  it("uses the free tier without a premium flag", () => {
    expect(resolveCloudMaxQuotaBytes(false)).toBe(CLOUD_MAX_TOTAL_QUOTA_FREE);
  });

  it("uses the pro tier with a premium flag", () => {
    expect(resolveCloudMaxQuotaBytes(true)).toBe(CLOUD_MAX_TOTAL_QUOTA_PRO);
  });
});

describe("canAcceptCloudFile", () => {
  it("accepts a file within the quota", () => {
    expect(canAcceptCloudFile(100, 50, CLOUD_MAX_TOTAL_QUOTA_FREE)).toBe(true);
  });

  it("rejects a file exceeding the quota", () => {
    expect(canAcceptCloudFile(CLOUD_MAX_TOTAL_QUOTA_FREE, 1, CLOUD_MAX_TOTAL_QUOTA_FREE)).toBe(false);
  });
});

describe("formatCloudBytes", () => {
  it("formats bytes, kilobytes, megabytes and gigabytes", () => {
    expect(formatCloudBytes(512)).toBe("512 B");
    expect(formatCloudBytes(2048)).toBe("2.0 KB");
    expect(formatCloudBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatCloudBytes(1024 * 1024 * 1024)).toBe("1.0 GB");
  });
});

describe("isCloudPreviewable", () => {
  it("allows images and pdf only", () => {
    expect(isCloudPreviewable("image/png")).toBe(true);
    expect(isCloudPreviewable("application/pdf")).toBe(true);
    expect(isCloudPreviewable("text/plain")).toBe(false);
    expect(isCloudPreviewable("video/mp4")).toBe(false);
  });
});
