import { describe, it, expect, beforeEach } from "vitest";
import {
  getSiteName,
  urlMatches,
  findMatchingEntries,
  credentialsAlreadyKnown,
  escapeHtml,
  sanitizeForChromeMessage,
  getTextFromNode,
  setHTML } from
"./utils";

describe("getSiteName", () => {
  it("extracts hostname from URL", () => {
    expect(getSiteName("https://github.com/path")).toBe("github.com");
  });

  it("strips www prefix", () => {
    expect(getSiteName("https://www.google.com")).toBe("google.com");
  });

  it("returns raw URL on parse failure", () => {
    expect(getSiteName("not-a-url")).toBe("not-a-url");
  });
});

describe("urlMatches", () => {
  it("matches exact hostname", () => {
    expect(urlMatches({ url: "https://github.com" }, "https://github.com/dashboard")).toBe(true);
  });

  it("matches with www difference", () => {
    expect(urlMatches({ url: "https://github.com" }, "https://www.github.com/x")).toBe(true);
  });

  it("matches subdomain of entry", () => {
    expect(urlMatches({ url: "https://google.com" }, "https://mail.google.com")).toBe(true);
  });

  it("matches entry subdomain of page", () => {
    expect(urlMatches({ url: "https://mail.google.com" }, "https://google.com")).toBe(true);
  });

  it("matches 2nd-level domain (relaxed)", () => {
    expect(urlMatches({ url: "https://bingx.com" }, "https://app.bingx.com")).toBe(true);
  });

  it("matches co.uk via PSL", () => {
    expect(urlMatches({ url: "https://barclays.co.uk" }, "https://app.barclays.co.uk")).toBe(true);
  });

  it("rejects different co.uk domains via PSL", () => {
    expect(urlMatches({ url: "https://barclays.co.uk" }, "https://lloyds.co.uk")).toBe(false);
  });

  it("matches com.au via PSL", () => {
    expect(urlMatches({ url: "https://example.com.au" }, "https://sub.example.com.au")).toBe(true);
  });

  it("isolates unrelated github.io tenants using the private PSL", () => {
    expect(urlMatches({ url: "https://foo.github.io" }, "https://bar.github.io")).toBe(false);
  });

  it("matches same github.io subdomain", () => {
    expect(urlMatches({ url: "https://foo.github.io" }, "https://blog.foo.github.io")).toBe(true);
  });

  it("returns false for different domains", () => {
    expect(urlMatches({ url: "https://github.com" }, "https://gitlab.com")).toBe(false);
  });

  it("returns false for no entry url", () => {
    expect(urlMatches({}, "https://github.com")).toBe(false);
  });

  it("handles entry without protocol", () => {
    expect(urlMatches({ url: "github.com" }, "https://github.com")).toBe(true);
  });

  it("handles entry with path", () => {
    expect(urlMatches({ url: "https://github.com/path" }, "https://github.com")).toBe(true);
  });

  it("exactHost option refuses sibling subdomains but keeps www equivalence", () => {
    expect(urlMatches({ url: "https://example.com" }, "https://www.example.com/login", { exactHost: true })).toBe(true);
    expect(urlMatches({ url: "https://example.com" }, "https://accounts.example.com/login", { exactHost: true })).toBe(false);
    expect(urlMatches({ url: "https://example.com" }, "https://accounts.example.com/login")).toBe(true);
  });
});

describe("findMatchingEntries", () => {
  const entries = [
  { id: "1", url: "https://github.com", folder: "identifiants" },
  { id: "2", url: "https://gitlab.com", folder: "identifiants" },
  { id: "3", url: "https://github.com", folder: "seeds" }];


  it("returns entries matching URL", () => {
    const result = findMatchingEntries(entries, "https://github.com/dashboard");
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("1");
  });

  it("excludes seed entries", () => {
    const result = findMatchingEntries(entries, "https://github.com");
    expect(result.every((e) => e.folder !== "seeds")).toBe(true);
  });
});

describe("credentialsAlreadyKnown", () => {
  const entries = [
  {
    id: "1",
    url: "https://github.com",
    username: "user@example.com",
    password: "secret123",
    folder: "identifiants"
  }];


  it("returns true for matching credentials", () => {
    expect(
      credentialsAlreadyKnown(entries, {
        username: "user@example.com",
        password: "secret123",
        url: "https://github.com"
      })
    ).toBe(true);
  });

  it("returns false for different password", () => {
    expect(
      credentialsAlreadyKnown(entries, {
        username: "user@example.com",
        password: "wrong",
        url: "https://github.com"
      })
    ).toBe(false);
  });

  it("returns false when no password provided", () => {
    expect(
      credentialsAlreadyKnown(entries, {
        username: "user@example.com",
        url: "https://github.com"
      })
    ).toBe(false);
  });
});

describe("escapeHtml", () => {
  it("escapes HTML entities", () => {
    expect(escapeHtml("<script>alert('xss')</script>")).toContain("&lt;");
    expect(escapeHtml("<script>alert('xss')</script>")).not.toContain("<script>");
  });

  it("escapes ampersand", () => {
    expect(escapeHtml("a & b")).toBe("a &amp; b");
  });

  it("escapes angle brackets", () => {
    const result = escapeHtml("<b>bold</b>");
    expect(result).toContain("&lt;");
    expect(result).not.toContain("<b>");
  });
});

describe("sanitizeForChromeMessage (content-src)", () => {
  it("removes circular references", () => {
    const a: any = { x: 1 };
    a.self = a;
    const result = sanitizeForChromeMessage(a) as any;
    expect(result.x).toBe(1);
    expect(result.self).toBeUndefined();
  });

  it("converts BigInt to string", () => {
    const result = sanitizeForChromeMessage({ val: BigInt(42) }) as any;
    expect(result.val).toBe("42");
  });

  it("removes functions", () => {
    const result = sanitizeForChromeMessage({ fn: () => {}, keep: "yes" }) as any;
    expect(result.fn).toBeUndefined();
    expect(result.keep).toBe("yes");
  });
});

describe("getTextFromNode", () => {
  it("returns empty for null", () => {
    expect(getTextFromNode(null)).toBe("");
  });

  it("extracts text content", () => {
    const el = document.createElement("span");
    el.textContent = "Hello World";
    expect(getTextFromNode(el)).toBe("Hello World");
  });

  it("normalizes whitespace", () => {
    const el = document.createElement("span");
    el.textContent = "  Hello   World  ";
    expect(getTextFromNode(el)).toBe("Hello World");
  });
});

describe("setHTML", () => {
  it("sets HTML safely without executing scripts", () => {
    const el = document.createElement("div");
    setHTML(el, "<p>Hello</p>");
    expect(el.innerHTML).toContain("<p>Hello</p>");
  });
});