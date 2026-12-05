import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("PairReceiveScreen — Android", () => {
  const src = readFile("./PairReceiveScreen.tsx");

  it("stores the secret key received at pairing before unlocking the vault", () => {
    const store = src.indexOf("setStoredSecretKey(payload.secretKey)");
    const unlock = src.indexOf("unlockWithVault(");
    expect(store).toBeGreaterThan(-1);
    expect(unlock).toBeGreaterThan(-1);
    expect(store).toBeLessThan(unlock);
  });
});
