import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, expect, it, vi } from "vitest";

describe("getNextDerivationIndex", () => {
  it("gives two orders created in the same tick two different deposit addresses", async () => {
    // Without the in-memory reservation both calls read the same maximum and return the
    // same index, so both orders share an address and one payment credits both.
    process.env.PREMIUM_STORE_DIR = mkdtempSync(join(tmpdir(), "vk-crypto-"));
    vi.resetModules();
    const { getNextDerivationIndex } = await import("../store");

    const first = getNextDerivationIndex("USDC");
    const second = getNextDerivationIndex("USDC");

    expect(second).toBe(first + 1);
  });

  it("keeps a separate sequence per currency", async () => {
    process.env.PREMIUM_STORE_DIR = mkdtempSync(join(tmpdir(), "vk-crypto-"));
    vi.resetModules();
    const { getNextDerivationIndex } = await import("../store");

    getNextDerivationIndex("USDC");
    getNextDerivationIndex("USDC");

    expect(getNextDerivationIndex("BTC")).toBe(0);
  });
});
