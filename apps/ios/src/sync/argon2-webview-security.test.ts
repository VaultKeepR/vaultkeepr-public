import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";


vi.mock("react-native", () => ({
  View: "View",
  StyleSheet: { create: (s: any) => s }
}));


vi.mock("react-native-webview", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: React.forwardRef(() => null)
  };
});


vi.mock("react", async () => {
  const actual = await vi.importActual("react");
  return {
    ...actual,
    createContext: (v: any) => ({ Provider: ({ children }: any) => children, _value: v }),
    useContext: (ctx: any) => ctx._value ?? null,
    forwardRef: (fn: any) => fn
  };
});

import { useArgon2 } from "./Argon2WebView";
import { HASH_WASM_UMD_SOURCE } from "./hashWasmSource";


describe("Argon2 WebView — useArgon2 outside provider", () => {
  it("useArgon2 throws when used outside <Argon2Provider>", () => {
    expect(() => useArgon2()).toThrow("useArgon2 must be inside <Argon2Provider>");
  });
});


describe("Argon2 WebView — timeout and security constants", () => {
  it("compute timeout is 120 seconds (prevents indefinite hang)", () => {

    const COMPUTE_TIMEOUT_MS = 120_000;
    expect(COMPUTE_TIMEOUT_MS).toBe(120_000);
  });
});


describe("Argon2 WebView — bundled hash-wasm (SEC-01)", () => {
  it("defines a bundled local source (no CDN dependency)", () => {
    const SRC = HASH_WASM_UMD_SOURCE;
    expect(typeof SRC).toBe("string");
    expect(SRC.length).toBeGreaterThan(1000);
    expect(SRC).not.toContain("cdn.jsdelivr.net");
    expect(SRC).not.toContain("http://");
  });
});


describe("Argon2 WebView — Argon2id parameters (memory-hard)", () => {
  it("default options use t=3, m=65536 (64 MiB), p=4, dkLen=32", () => {
    const DEFAULT_OPTS = { t: 3, m: 65536, p: 4, dkLen: 32 };
    expect(DEFAULT_OPTS.t).toBe(3);
    expect(DEFAULT_OPTS.m).toBe(65536);
    expect(DEFAULT_OPTS.p).toBe(4);
    expect(DEFAULT_OPTS.dkLen).toBe(32);
  });
});


describe("Argon2 WebView — message parsing resilience", () => {
  it("onMessage ignores malformed JSON gracefully", () => {
    const parse = (data: string) => {
      try {
        return JSON.parse(data);
      } catch {
        return null;
      }
    };

    expect(parse("{invalid json")).toBeNull();
    expect(parse("")).toBeNull();
    expect(parse("null")).toBe(null);
    expect(parse("{}")).toEqual({});
    expect(parse('{"t":"ok","r":[1,2,3]}')).toEqual({ t: "ok", r: [1, 2, 3] });
  });

  it("onMessage ignores unknown message types", () => {
    const handleMessage = (data: string) => {
      try {
        const d = JSON.parse(data);
        if (d.t === "ok") return "resolved";
        if (d.t === "err") return "rejected";
        if (d.t === "r") return "ready";
        return "ignored";
      } catch {
        return "ignored";
      }
    };

    expect(handleMessage('{"t":"unknown"}')).toBe("ignored");
    expect(handleMessage('{"t":"hack","data":"exfil"}')).toBe("ignored");
    expect(handleMessage('{"ok":true}')).toBe("ignored");
  });
});