import { describe, expect, it } from "vitest";
import { sanitizeLogText } from "./log-sanitize";

describe("IPFS log sanitization", () => {
  it("neutralizes C0 control characters and DEL without dropping printable text", () => {
    const cleaned = sanitizeLogText("pin\u0000\n\r\tfailed\u007f: bad gateway", 120);
    expect(cleaned).toBe("pin failed : bad gateway");
    for (let i = 0; i < cleaned.length; i += 1) {
      const code = cleaned.charCodeAt(i);
      expect(code <= 0x1f || code === 0x7f).toBe(false);
    }
  });

  it("collapses consecutive control characters and truncates to the requested limit", () => {
    expect(sanitizeLogText("a\u0000\n\nb", 120)).toBe("a b");
    expect(sanitizeLogText("abcdef", 3)).toBe("abc");
    expect(sanitizeLogText(null, 10)).toBe("");
    expect(sanitizeLogText(undefined, 10)).toBe("");
  });
});
