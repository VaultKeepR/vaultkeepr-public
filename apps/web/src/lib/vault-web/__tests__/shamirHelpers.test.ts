import { describe, expect, it } from "vitest";
import { createEmptyVault, createEntry } from "@vaultkeepr/core";
import {
  combineFragmentsAndDecrypt,
  createFragmentedVault,
  DEFAULT_FRAGMENTED_CONFIG,
  generateRecoveryId
} from "@vaultkeepr/recovery";
import { bytesToBase64, parseShardInput, shardFileName, thresholdOptions } from "../shamirHelpers";

describe("thresholdOptions", () => {
  it("returns 2..total-1 for a five shard layout", () => {
    expect(thresholdOptions(5)).toEqual([2, 3, 4]);
  });

  it("returns a single option for three shards", () => {
    expect(thresholdOptions(3)).toEqual([2]);
  });

  it("returns no options below three shards", () => {
    expect(thresholdOptions(2)).toEqual([]);
    expect(thresholdOptions(1)).toEqual([]);
  });

  it("returns 2..total-1 for a seven shard layout", () => {
    expect(thresholdOptions(7)).toEqual([2, 3, 4, 5, 6]);
  });
});

describe("shardFileName", () => {
  it("builds a one-based shard file name with the date stamp", () => {
    expect(shardFileName(0, 5, "2026-09-12")).toBe("vaultkeepr-shard-1-of-5-2026-09-12.txt");
    expect(shardFileName(4, 5, "2026-09-12")).toBe("vaultkeepr-shard-5-of-5-2026-09-12.txt");
  });
});

describe("parseShardInput", () => {
  it("decodes base64 shard content", () => {
    const bytes = new Uint8Array([1, 2, 3, 250]);
    expect(parseShardInput(bytesToBase64(bytes))).toEqual(bytes);
  });

  it("tolerates whitespace and newlines from pasted shard files", () => {
    const bytes = new Uint8Array([9, 8, 7, 200, 11]);
    const wrapped = bytesToBase64(bytes).match(/.{1,4}/g)!.join("\n");
    expect(parseShardInput(wrapped)).toEqual(bytes);
    expect(parseShardInput(`  ${bytesToBase64(bytes)}  `)).toEqual(bytes);
  });

  it("decodes hex shard content with or without 0x prefix", () => {
    expect(parseShardInput("0x0a0bff")).toEqual(new Uint8Array([10, 11, 255]));
    expect(parseShardInput("0a0bff")).toEqual(new Uint8Array([10, 11, 255]));
  });

  it("returns null for empty or invalid input", () => {
    expect(parseShardInput("")).toBeNull();
    expect(parseShardInput("   ")).toBeNull();
    expect(parseShardInput("not a shard!!")).toBeNull();
  });
});

describe("shard round-trip", () => {
  it("rebuilds the vault from pasted shards through create and combine (2-of-3)", async () => {
    const vault = {
      ...createEmptyVault(),
      entries: [
        createEntry({ url: "https://example.com", username: "ada", password: "shamir-pass-123" })
      ]
    };
    const recoveryId = "a".repeat(32);
    const { encryptedVault, fragments } = await createFragmentedVault(vault, recoveryId, {
      ...DEFAULT_FRAGMENTED_CONFIG,
      threshold: 2,
      total: 3
    });
    const pasted = fragments.map((fragment) => parseShardInput(bytesToBase64(fragment))!);
    const recovered = await combineFragmentsAndDecrypt(pasted.slice(0, 2), encryptedVault, 2);
    expect(recovered.entries.length).toBe(1);
    expect(recovered.entries[0].password).toBe("shamir-pass-123");
  });

  it("rebuilds the vault from base64 shard files with the default 3-of-5 layout", async () => {
    const vault = {
      ...createEmptyVault(),
      entries: [
        createEntry({ url: "", username: "bob", password: "hunter2hunter2" })
      ]
    };
    const recoveryId = generateRecoveryId();
    const { encryptedVault, fragments } = await createFragmentedVault(vault, recoveryId);
    const files = fragments.map((fragment, i) => ({
      name: shardFileName(i, 5, "2026-09-12"),
      content: bytesToBase64(fragment)
    }));
    const pasted = files.map((file) => parseShardInput(file.content)!);
    const recovered = await combineFragmentsAndDecrypt(pasted.slice(1, 4), encryptedVault, 3);
    expect(recovered.entries[0].password).toBe("hunter2hunter2");
  });
});
