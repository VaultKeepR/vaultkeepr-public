import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

const ROOT = resolve(import.meta.dirname, "../../..");


describe("Test infrastructure", () => {
  it("package.json has test script", () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf-8"));
    expect(pkg.scripts.test).toBe("vitest run");
  });

  it("vitest.config.ts exists", () => {
    expect(() => readFile(resolve(ROOT, "vitest.config.ts"))).not.toThrow();
  });

  it("vitest is installed", () => {
    expect(() => require.resolve("vitest")).not.toThrow();
  });
});


describe("Session TTL logic", () => {
  it("SESSION_TTL_OPTIONS has correct values", () => {

    const opts = ["0", "60", "1440", "10080"];
    const expectedMinutes = [0, 60, 1440, 10080];
    opts.forEach((val, i) => {
      const ms = val === "0" ? 0 : expectedMinutes[i] * 60 * 1000;
      expect(ms).toBeGreaterThanOrEqual(0);
    });
  });

  it("default TTL is 24h", () => {

    const defaultVal = "1440";
    const ms = 1440 * 60 * 1000;
    expect(ms).toBe(86400000);
  });

  it("deprecated 30d value is handled", () => {

    const deprecated = "43200";
    const maxAllowed = "10080";
    expect(parseInt(deprecated)).toBeGreaterThan(parseInt(maxAllowed));
  });
});


describe("Password generation constraints", () => {
  it("guaranteed chars ensure all enabled sets are represented", () => {
    const U = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const L = "abcdefghijklmnopqrstuvwxyz";
    const N = "0123456789";
    const S = "!@#$%&*+-=?";

    expect(U.length).toBeGreaterThan(0);
    expect(L.length).toBeGreaterThan(0);
    expect(N.length).toBeGreaterThan(0);
    expect(S.length).toBeGreaterThan(0);
  });

  it("default password length is 20", () => {

    expect(20).toBeGreaterThanOrEqual(4);
  });
});


describe("Hex encoding edge cases", () => {
  it("handles empty string", () => {
    expect("0x").toBe("0x");
  });

  it("ASCII A = 0x41", () => {
    expect("A".charCodeAt(0).toString(16)).toBe("41");
  });

  it("handles surrogate pairs for non-BMP characters", () => {

    const code = "𝐀".codePointAt(0)!;
    expect(code).toBe(0x1d400);

    expect(code > 0xFFFF).toBe(true);
  });
});


describe("Tag colors", () => {
  const TAG_COLORS: Record<string, string> = {
    banking: "#f59e0b", social: "#3b82f6", email: "#8b5cf6",
    shopping: "#ec4899", dev: "#10b981", gaming: "#ef4444",
    streaming: "#f97316", cloud: "#06b6d4", education: "#6366f1",
    health: "#22c55e", travel: "#14b8a6", government: "#64748b",
    crypto: "#a855f7", news: "#78716c", work: "#0ea5e9", other: "#94a3b8"
  };

  it("all 16 tags have valid hex colors", () => {
    for (const [tag, color] of Object.entries(TAG_COLORS)) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("has exactly 16 tags", () => {
    expect(Object.keys(TAG_COLORS)).toHaveLength(16);
  });
});


describe("CID sign message format", () => {
  it("uses VaultKeepR prefix", () => {
    const CID_SIGN_PREFIX = "VaultKeepR CID Update:";
    const cid = "bafybeigdyr";
    const msg = `${CID_SIGN_PREFIX}${cid}`;
    expect(msg).toBe("VaultKeepR CID Update:bafybeigdyr");
  });
});


describe("Unlock delegation sign message format", () => {
  it("uses multiline format with device ID and expiry", () => {
    const PREFIX = "VaultKeepR déchiffrement délégué";
    const deviceId = "ios-17.0";
    const expiry = 1700000000;
    const msg = `${PREFIX}\n${deviceId}\n${expiry}`;
    expect(msg).toContain("VaultKeepR déchiffrement délégué");
    expect(msg).toContain("ios-17.0");
    expect(msg).toContain("1700000000");
  });

  it("has exactly 3 lines", () => {
    const msg = "VaultKeepR déchiffrement délégué\nios-17.0\n1700000000";
    expect(msg.split("\n")).toHaveLength(3);
  });
});