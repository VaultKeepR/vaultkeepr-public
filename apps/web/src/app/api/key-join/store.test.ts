import { describe, it, expect, beforeEach } from "vitest";
import { joinCount, JOIN_MAX_ENTRIES, JOIN_TTL_MS, putJoin, takeJoin } from "./store";

const ID_A = "a".repeat(64);
const ID_B = "b".repeat(64);
const BLOB = { version: 1, salt: "00", encrypted: { nonce: "00", ciphertext: "00" } };

beforeEach(() => {
  // Empty the store between cases: a blob is single-use, so reading it clears it.
  takeJoin(ID_A);
  takeJoin(ID_B);
});

describe("key-join store: single use, expiry, capacity", () => {
  it("gives a blob once, then nothing", () => {
    expect(putJoin(ID_A, BLOB, 1_000)).toBe("stored");
    expect(takeJoin(ID_A, 2_000)).toEqual(BLOB);
    expect(takeJoin(ID_A, 3_000)).toBeNull();
  });

  it("refuses a second blob under the same ID, and keeps the first", () => {
    putJoin(ID_A, BLOB, 1_000);
    expect(putJoin(ID_A, { ...BLOB, salt: "ff" }, 1_500)).toBe("exists");
    expect(takeJoin(ID_A, 2_000)).toEqual(BLOB);
  });

  it("forgets a blob after its lifetime, even if nobody read it", () => {
    putJoin(ID_A, BLOB, 1_000);
    expect(takeJoin(ID_A, 1_000 + JOIN_TTL_MS)).toBeNull();
  });

  it("reuses an ID whose blob has expired", () => {
    putJoin(ID_A, BLOB, 1_000);
    expect(putJoin(ID_A, BLOB, 1_000 + JOIN_TTL_MS)).toBe("stored");
  });

  it("refuses new blobs when the store is full, and frees room as blobs expire", () => {
    for (let i = 0; i < JOIN_MAX_ENTRIES; i++) {
      const id = i.toString(16).padStart(64, "0");
      expect(putJoin(id, BLOB, 1_000)).toBe("stored");
    }
    expect(joinCount()).toBe(JOIN_MAX_ENTRIES);
    expect(putJoin(ID_B, BLOB, 1_000)).toBe("full");
    expect(putJoin(ID_B, BLOB, 1_000 + JOIN_TTL_MS)).toBe("stored");
    for (let i = 0; i < JOIN_MAX_ENTRIES; i++) takeJoin(i.toString(16).padStart(64, "0"), 1_000 + JOIN_TTL_MS);
    takeJoin(ID_B, 1_000 + JOIN_TTL_MS);
  });
});
