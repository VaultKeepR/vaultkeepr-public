import { describe, it, expect, beforeEach } from "vitest";
import {
  escapeHtml,
  getSiteName,
  urlMatches,
  findMatchingEntries,
  sanitizeForChromeMessage,
  getTextFromNode,
  SECTION_TAGS,
  stripDiacritics,
  includesIgnoreAccents } from
"../../content-src/utils.js";


describe("escapeHtml", () => {
  it("escapes ampersands", () => {
    expect(escapeHtml("a&b")).toBe("a&amp;b");
  });

  it("escapes angle brackets", () => {
    expect(escapeHtml("<script>")).toBe("&lt;script&gt;");
  });

  it("escapes double quotes", () => {
    expect(escapeHtml('a"b')).toBe("a&quot;b");
  });

  it("escapes single quotes", () => {
    expect(escapeHtml("a'b")).toBe("a&#39;b");
  });

  it("escapes multiple special chars", () => {
    expect(escapeHtml('<div class="x">hello</div>')).toBe(
      "&lt;div class=&quot;x&quot;&gt;hello&lt;/div&gt;"
    );
  });

  it("returns empty string for empty input", () => {
    expect(escapeHtml("")).toBe("");
  });

  it("does not modify plain text", () => {
    expect(escapeHtml("hello world 123")).toBe("hello world 123");
  });
});


describe("getSiteName", () => {
  it("extracts hostname from URL", () => {
    expect(getSiteName("https://example.com/page")).toBe("example.com");
  });

  it("strips www prefix", () => {
    expect(getSiteName("https://www.example.com")).toBe("example.com");
  });

  it("returns raw string for invalid URL", () => {
    expect(getSiteName("not-a-url")).toBe("not-a-url");
  });
});


describe("urlMatches", () => {
  it("matches exact hostnames", () => {
    expect(urlMatches({ url: "https://example.com" }, "https://example.com/page")).toBe(true);
  });

  it("ignores www prefix", () => {
    expect(urlMatches({ url: "https://www.example.com" }, "https://example.com")).toBe(true);
  });

  it("matches subdomains", () => {
    expect(urlMatches({ url: "example.com" }, "https://sub.example.com")).toBe(true);
  });

  it("matches 2nd-level domain relaxation", () => {
    expect(urlMatches({ url: "https://mail.google.com" }, "https://docs.google.com")).toBe(true);
  });

  it("rejects different domains", () => {
    expect(urlMatches({ url: "https://example.com" }, "https://google.com")).toBe(false);
  });

  it("returns false for entries without URL", () => {
    expect(urlMatches({}, "https://example.com")).toBe(false);
  });

  it("returns false for invalid URLs", () => {
    expect(urlMatches({ url: "not-valid" }, "also-invalid")).toBe(false);
  });
});


describe("findMatchingEntries", () => {
  const entries = [
  { id: "1", url: "https://example.com", username: "user1", password: "pass1" },
  { id: "2", url: "https://google.com", username: "user2", password: "pass2" },
  { id: "3", url: "https://example.com", username: "user3", password: "pass3", folder: "seeds" },
  { id: "4", url: "https://other.com", username: "user4", password: "pass4" }];


  it("finds matching entries by URL", () => {
    const result = findMatchingEntries(entries, "https://example.com/page");
    expect(result).toHaveLength(1);
  });

  it("excludes seed folder entries", () => {
    const result = findMatchingEntries(entries, "https://example.com/page");
    expect(result.every((e) => e.folder !== "seeds")).toBe(true);
  });

  it("returns empty for no matches", () => {
    const result = findMatchingEntries(entries, "https://nomatch.com");
    expect(result).toHaveLength(0);
  });
});


describe("sanitizeForChromeMessage (content)", () => {
  it("removes functions from objects", () => {
    const obj = { a: 1, fn: () => {} };
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: 1 });
  });

  it("handles circular references", () => {
    const obj: any = { a: 1 };
    obj.self = obj;
    expect(sanitizeForChromeMessage(obj)).toEqual({ a: 1 });
  });

  it("returns empty object on failure", () => {

    const obj = { val: BigInt(1) };
    const result = sanitizeForChromeMessage(obj);
    expect(result).toEqual({ val: "1" });
  });
});


describe("getTextFromNode", () => {
  it("returns empty string for null", () => {
    expect(getTextFromNode(null)).toBe("");
  });

  it("extracts text content", () => {
    const div = document.createElement("div");
    div.textContent = "hello world";
    expect(getTextFromNode(div)).toBe("hello world");
  });

  it("normalizes whitespace", () => {
    const div = document.createElement("div");
    div.textContent = "  hello   world  ";
    expect(getTextFromNode(div)).toBe("hello world");
  });
});


describe("SECTION_TAGS", () => {
  it("contains expected tags", () => {
    expect(SECTION_TAGS.has("form")).toBe(true);
    expect(SECTION_TAGS.has("button")).toBe(true);
    expect(SECTION_TAGS.has("input")).toBe(true);
    expect(SECTION_TAGS.has("select")).toBe(true);
    expect(SECTION_TAGS.has("textarea")).toBe(true);
  });

  it("does not contain non-section tags", () => {
    expect(SECTION_TAGS.has("div")).toBe(false);
    expect(SECTION_TAGS.has("span")).toBe(false);
  });
});




describe("stripDiacritics", () => {
  it("strips French acute accents", () => {
    expect(stripDiacritics("Créer un compte")).toBe("Creer un compte");
  });

  it("strips French grave and circumflex", () => {
    expect(stripDiacritics("Où êtes-vous")).toBe("Ou etes-vous");
  });

  it("strips German umlauts", () => {
    expect(stripDiacritics("Ändern")).toBe("Andern");
  });

  it("strips Spanish tilde", () => {
    expect(stripDiacritics("Regístrate")).toBe("Registrate");
  });

  it("leaves ASCII unchanged", () => {
    expect(stripDiacritics("Sign in to your account")).toBe("Sign in to your account");
  });

  it("returns empty string for empty input", () => {
    expect(stripDiacritics("")).toBe("");
  });

  it("leaves ß as-is (NFD does not split ligatures)", () => {




    expect(stripDiacritics("straße")).toBe("straße");
  });
});

describe("includesIgnoreAccents", () => {
  it("matches accented text against ASCII keyword", () => {
    expect(includesIgnoreAccents("Créer un compte", "creer un compte")).toBe(true);
  });

  it("matches ASCII text against accented keyword", () => {
    expect(includesIgnoreAccents("Creer un compte", "créer un compte")).toBe(true);
  });

  it("returns false for non-substring match", () => {
    expect(includesIgnoreAccents("Créer un compte", "supprimer")).toBe(false);
  });

  it("handles both sides with diacritics", () => {

    expect(includesIgnoreAccents("Créer un compte", "créer un compte")).toBe(true);
  });
});