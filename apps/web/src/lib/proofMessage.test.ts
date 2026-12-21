import { describe, it, expect } from "vitest";
import { PROOF_WINDOW_MS, formatProofMessage, isFreshProof, parseProofMessage } from "./proofMessage";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const NOW = 1_700_000_000_000;

describe("owner proof message", () => {
  it("writes the pinned format (the client test pins the same string)", () => {
    expect(formatProofMessage(ADDR, "upload", NOW)).toBe(`VaultKeepR:${ADDR}:upload:${NOW}`);
  });

  it("parses what it writes", () => {
    expect(parseProofMessage(formatProofMessage(ADDR, "alias-list", NOW))).toEqual({
      address: ADDR,
      action: "alias-list",
      timestampMs: NOW
    });
  });

  it("rejects the legacy two-part message and other shapes", () => {
    expect(parseProofMessage(`VaultKeepR:${ADDR}`)).toBeNull();
    expect(parseProofMessage(`VaultKeepR:${ADDR}:upload:${NOW}:extra`)).toBeNull();
    expect(parseProofMessage(`Other:${ADDR}:upload:${NOW}`)).toBeNull();
    expect(parseProofMessage(`VaultKeepR:0x12:upload:${NOW}`)).toBeNull();
    expect(parseProofMessage(`VaultKeepR:${ADDR}:Upload:${NOW}`)).toBeNull();
    expect(parseProofMessage(`VaultKeepR:${ADDR}:upload:-1`)).toBeNull();
    expect(parseProofMessage(`VaultKeepR:${ADDR}:upload:${NOW}.5`)).toBeNull();
  });
});

describe("owner proof window", () => {
  it("accepts a time inside the window, on either side (clock skew)", () => {
    expect(isFreshProof(NOW, NOW)).toBe(true);
    expect(isFreshProof(NOW - 4 * 60 * 1000, NOW)).toBe(true);
    expect(isFreshProof(NOW + 4 * 60 * 1000, NOW)).toBe(true);
  });

  it("accepts exactly the window edge and refuses past it", () => {
    expect(isFreshProof(NOW - PROOF_WINDOW_MS, NOW)).toBe(true);
    expect(isFreshProof(NOW - PROOF_WINDOW_MS - 1, NOW)).toBe(false);
    expect(isFreshProof(NOW + PROOF_WINDOW_MS + 1, NOW)).toBe(false);
  });

  it("the window is five minutes", () => {
    expect(PROOF_WINDOW_MS).toBe(300_000);
  });
});
