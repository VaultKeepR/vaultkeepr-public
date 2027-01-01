import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const CONFIG = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../config.json"), "utf8")
) as Record<string, string>;
const BUILD = readFileSync(resolve(import.meta.dirname, "../../build.js"), "utf8");

describe("extension legacy background configuration", () => {
  it("pins the public legacy contract and Pimlico proxy in config.json", () => {
    expect(CONFIG.legacyContractAddress).toBe("0xaa39bc6e586bcb91b273e41f8d830b2e826d5d04");
    expect(CONFIG.pimlicoProxyUrl).toBe("https://vault.vaultkeepr.xyz/api/relay/bundler");
  });

  it("injects them into the background bundle from config.json, not only popup-src/.env", () => {
    expect(BUILD).toContain("buildConfig.legacyContractAddress");
    expect(BUILD).toContain("buildConfig.pimlicoProxyUrl");
    expect(BUILD).toContain('bgDefine["process.env.PIMLICO_PROXY_URL"]');
    expect(BUILD).toContain('bgDefine["process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS"]');
    expect(BUILD).toContain('bgDefine["process.env.LEGACY_CONTRACT_ADDRESS"]');
  });
});
