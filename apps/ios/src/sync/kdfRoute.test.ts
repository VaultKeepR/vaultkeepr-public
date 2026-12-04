import {describe, it, expect} from "vitest";
import {deriveV3Key} from "./kdfRoute";

const salt = new Uint8Array([1, 2, 3]);
const key = (n: number) => new Uint8Array([n]);

describe("deriveV3Key", () => {
  it("uses the WebView derivation when one is given, and never the JS one", async () => {
    const calls: string[] = [];
    const webview = async (p: string, s: string) => { calls.push(`webview:${p}:${s}`); return key(1); };
    const js = (p: string, s: string) => { calls.push(`js:${p}:${s}`); return key(2); };
    const out = await deriveV3Key(webview, js, "pw", "0xabc", salt);
    expect(out).toEqual(key(1));
    expect(calls).toEqual(["webview:pw:0xabc"]);
  });

  it("falls back to the JS derivation when no WebView derivation is given", async () => {
    const js = (p: string, s: string) => key(p.length + s.length);
    expect(await deriveV3Key(null, js, "pw", "0xabc", salt)).toEqual(key(7));
  });
});
