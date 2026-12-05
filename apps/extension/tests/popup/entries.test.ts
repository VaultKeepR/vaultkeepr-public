import { describe, it, expect } from "vitest";
import {
  getSiteName,
  getDisplaySiteName,
  getFaviconUrl,
  entryMatchesTab,
  getCurrentPageHost,
  isWebPage } from
"../../popup-src/src/lib/entries.js";


describe("getSiteName (entries)", () => {
  it("extracts hostname", () => {
    expect(getSiteName("https://example.com/page")).toBe("example.com");
  });

  it("strips www", () => {
    expect(getSiteName("https://www.example.com")).toBe("example.com");
  });

  it("returns fallback for invalid URL", () => {
    expect(getSiteName("not-valid")).toBe("not-valid");
  });

  it("returns Sans nom for empty", () => {
    expect(getSiteName("")).toBe("Sans nom");
  });
});


describe("getDisplaySiteName", () => {
  it("capitalizes first letter", () => {
    expect(getDisplaySiteName("https://example.com")).toBe("Example");
  });

  it("strips generic subdomains", () => {
    expect(getDisplaySiteName("https://id.fnac.com")).toBe("Fnac");
    expect(getDisplaySiteName("https://auth.google.com")).toBe("Google");
    expect(getDisplaySiteName("https://login.github.com")).toBe("Github");
  });

  it("returns IP addresses as-is", () => {
    expect(getDisplaySiteName("https://192.168.1.1")).toBe("192.168.1.1");
  });

  it("returns empty for empty input", () => {
    expect(getDisplaySiteName("")).toBe("");
    expect(getDisplaySiteName("  ")).toBe("");
  });

  it("handles single-segment domains", () => {
    expect(getDisplaySiteName("https://localhost")).toBe("Localhost");
  });
});





describe("getFaviconUrl", () => {
  it("returns chrome://favicon URL (no third-party IP leak)", () => {
    const url = getFaviconUrl("https://example.com");
    expect(url).toBe(
      "chrome://favicon/?size=32&pageUrl=" + encodeURIComponent("https://example.com/")
    );
  });

  it("handles non-URL input by prepending https://", () => {

    const url = getFaviconUrl("not-valid");
    expect(url).toContain("chrome://favicon/");
  });
});


describe("entryMatchesTab", () => {
  const entry = { id: "1", url: "https://example.com", username: "user", password: "pass" };

  it("matches exact hostname", () => {
    expect(entryMatchesTab(entry, "https://example.com/page")).toBe(true);
  });

  it("matches subdomain of entry", () => {
    expect(entryMatchesTab(entry, "https://sub.example.com")).toBe(true);
  });

  it("matches entry as subdomain of page", () => {
    const subEntry = { ...entry, url: "https://mail.example.com" };
    expect(entryMatchesTab(subEntry, "https://example.com")).toBe(true);
  });

  it("matches email username domain", () => {
    const emailEntry = { ...entry, url: "", username: "user@gmail.com" };
    expect(entryMatchesTab(emailEntry, "https://mail.google.com")).toBe(false);
    expect(entryMatchesTab(emailEntry, "https://gmail.com")).toBe(true);
  });

  it("returns false for different domains", () => {
    expect(entryMatchesTab(entry, "https://google.com")).toBe(false);
  });

  it("returns false for empty tab URL", () => {
    expect(entryMatchesTab(entry, "")).toBe(false);
  });
});


describe("getCurrentPageHost", () => {
  it("extracts hostname", () => {
    expect(getCurrentPageHost("https://example.com/page")).toBe("example.com");
  });

  it("strips www", () => {
    expect(getCurrentPageHost("https://www.example.com")).toBe("example.com");
  });

  it("returns empty for non-http protocols", () => {
    expect(getCurrentPageHost("ftp://example.com")).toBe("");
    expect(getCurrentPageHost("chrome-extension://abc")).toBe("");
  });

  it("returns empty for empty/invalid", () => {
    expect(getCurrentPageHost("")).toBe("");
    expect(getCurrentPageHost("not-url")).toBe("");
  });
});


describe("isWebPage", () => {
  it("returns true for http", () => {
    expect(isWebPage("http://example.com")).toBe(true);
  });

  it("returns true for https", () => {
    expect(isWebPage("https://example.com")).toBe(true);
  });

  it("returns false for other protocols", () => {
    expect(isWebPage("ftp://example.com")).toBe(false);
    expect(isWebPage("chrome-extension://abc")).toBe(false);
  });

  it("returns false for empty/invalid", () => {
    expect(isWebPage("")).toBe(false);
    expect(isWebPage("not-url")).toBe(false);
  });
});