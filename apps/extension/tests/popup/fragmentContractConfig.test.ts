import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const ACTIVE = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";

describe("Chrome extension fragment contract configuration", () => {
  it("pins config.json to the v2 contract only", () => {
    const config = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../../config.json"), "utf-8")
    ) as { fragmentContractAddress?: string; legacyFragmentContractAddress?: unknown };
    expect(config.fragmentContractAddress).toBe(ACTIVE);
    expect(config.legacyFragmentContractAddress).toBeUndefined();
  });

  it("wires setup and recovery to fragmentContractAddress only", () => {
    const recovery = readFileSync(
      resolve(import.meta.dirname, "../../popup-src/src/components/FragmentedRecoveryForm.tsx"),
      "utf-8"
    );
    const setup = readFileSync(
      resolve(import.meta.dirname, "../../popup-src/src/components/FragmentedSetupPanel.tsx"),
      "utf-8"
    );
    expect(recovery).toContain('const contractConfig: FragmentContractConfig = { contractAddress: extConfig?.fragmentContractAddress || "" };');
    expect(recovery).toContain("getFragmentFromChain(lookupIdHash, contractConfig)");
    expect(setup).toContain("setContractConfig({ contractAddress: c?.fragmentContractAddress || \"\" })");
    expect(recovery).not.toContain("legacyFragmentContractAddress");
    expect(setup).not.toContain("legacyFragmentContractAddress");
  });
});
