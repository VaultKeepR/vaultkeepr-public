










import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, "../../../..");

function getCsp(manifestName: string): string {
  const raw = readFileSync(
    resolve(REPO_ROOT, "apps/extension", manifestName),
    "utf8"
  );
  const json = JSON.parse(raw) as {
    content_security_policy?: {extension_pages?: string;};
  };
  const csp = json.content_security_policy?.extension_pages;
  if (!csp) throw new Error(`No CSP in ${manifestName}`);
  return csp;
}

function extractDirective(csp: string, name: string): string[] {
  const match = csp.match(new RegExp(`${name}\\s+([^;]+)`));
  if (!match) return [];
  return match[1].trim().split(/\s+/);
}

describe("Manifest CSP — connect-src IPFS gateway allowlist", () => {
  it("manifest.json allows https://ipfs.vaultkeepr.xyz (own gateway)", () => {
    const csp = getCsp("manifest.json");
    const connect = extractDirective(csp, "connect-src");
    expect(connect).toContain("https://ipfs.vaultkeepr.xyz");
  });

  it("manifest.json allows https://gateway.pinata.cloud (fallback)", () => {
    const csp = getCsp("manifest.json");
    const connect = extractDirective(csp, "connect-src");
    expect(connect).toContain("https://gateway.pinata.cloud");
  });
});

describe("Manifest CSP — img-src IPFS gateway allowlist", () => {
  it.each(["manifest.json"])(
    "%s allows https://ipfs.vaultkeepr.xyz for images",
    (name) => {
      const csp = getCsp(name);
      const img = extractDirective(csp, "img-src");
      expect(img).toContain("https://ipfs.vaultkeepr.xyz");
    }
  );

  it.each(["manifest.json"])(
    "%s drops the retired public gateways (ipfs.io, dweb.link)",
    (name) => {
      const csp = getCsp(name);
      const connect = extractDirective(csp, "connect-src");
      expect(connect).not.toContain("https://ipfs.io");
      expect(connect).not.toContain("https://dweb.link");
    }
  );
});

describe("Manifest CSP — security baseline", () => {
  it.each(["manifest.json"])(
    "%s forbids inline script execution (no 'unsafe-inline' in script-src)",
    (name) => {
      const csp = getCsp(name);
      const script = extractDirective(csp, "script-src");
      expect(script).not.toContain("'unsafe-inline'");
    }
  );

  it.each(["manifest.json"])(
    "%s forbids plugin execution (object-src 'none')",
    (name) => {
      const csp = getCsp(name);
      const object = extractDirective(csp, "object-src");
      expect(object).toContain("'none'");
    }
  );

  it.each(["manifest.json"])(
    "%s forbids iframe embedding (frame-src 'none')",
    (name) => {
      const csp = getCsp(name);
      const frame = extractDirective(csp, "frame-src");
      expect(frame).toContain("'none'");
    }
  );
});

describe("Manifest CSP — connect-src no arbitrary origins (P0-PRIV-03)", () => {






  it.each(["manifest.json"])(
    "%s does NOT allow arbitrary https://* in connect-src",
    (name) => {
      const csp = getCsp(name);
      const connect = extractDirective(csp, "connect-src");
      expect(connect).not.toContain("https://*");
    }
  );

  it.each(["manifest.json"])(
    "%s does NOT allow the bare https: scheme token in connect-src",
    (name) => {
      const csp = getCsp(name);
      const connect = extractDirective(csp, "connect-src");
      expect(connect).not.toContain("https:");
      expect(connect).not.toContain("http:");
    }
  );

  it.each(["manifest.json"])(
    "%s does NOT allow arbitrary http://* in connect-src",
    (name) => {
      const csp = getCsp(name);
      const connect = extractDirective(csp, "connect-src");
      expect(connect).not.toContain("http://*");
    }
  );

  it.each(["manifest.json"])(
    "%s allows the VaultKeepR API origin in connect-src",
    (name) => {
      const csp = getCsp(name);
      const connect = extractDirective(csp, "connect-src");
      expect(connect).toContain("https://app.vaultkeepr.xyz");
    }
  );
});

describe("Manifest origins — public site host for invitation links", () => {
  it("config.json points user-facing links at the public site origin", () => {
    const config = JSON.parse(
      readFileSync(resolve(REPO_ROOT, "apps/extension", "config.json"), "utf8")
    ) as { vaultAppUrl?: string; siteUrl?: string };
    expect(config.vaultAppUrl).toBe("https://app.vaultkeepr.xyz");
    expect(config.siteUrl).toBe("https://vaultkeepr.xyz");
  });
});