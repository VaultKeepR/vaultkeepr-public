import { describe, it, expect, vi } from "vitest";
import { formatProofMessage, signOwnerProof } from "../../background-src/proof.js";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const NOW = 1_700_000_000_000;

describe("owner proof (client)", () => {
  it("writes the pinned format (the server test pins the same string)", () => {
    expect(formatProofMessage(ADDR, "upload", NOW)).toBe(`VaultKeepR:${ADDR}:upload:${NOW}`);
  });

  it("signs a fresh message with the wallet and returns both parts", async () => {
    const hw = { address: ADDR, signMessage: vi.fn(async ({ message }: { message: string }) => `sig:${message}`) };
    const proof = await signOwnerProof(hw, "licence", NOW);
    expect(proof.message).toBe(`VaultKeepR:${ADDR}:licence:${NOW}`);
    expect(proof.signature).toBe(`sig:${proof.message}`);
    expect(hw.signMessage).toHaveBeenCalledWith({ message: proof.message });
  });

  it("uses the current time when none is given, so a proof is never reused", async () => {
    const hw = { address: ADDR, signMessage: async ({ message }: { message: string }) => message };
    const a = await signOwnerProof(hw, "upload");
    await new Promise((r) => setTimeout(r, 5));
    const b = await signOwnerProof(hw, "upload");
    expect(a.message).not.toBe(b.message);
  });
});
