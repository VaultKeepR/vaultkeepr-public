import { describe, it, expect, vi, afterEach } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { SiteAvatar } from "./SiteAvatar";

describe("web SiteAvatar", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a bundled SVG icon for a known site without any network call", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("network forbidden");
    });
    const html = renderToStaticMarkup(
      createElement(SiteAvatar, {
        url: "https://accounts.google.com/ServiceLogin",
        title: "Compte Google",
        size: 32,
        testId: "avatar"
      })
    );
    expect(html).toContain('data-site-icon="google"');
    expect(html).toContain("<svg");
    expect(html).toContain("<path");
    expect(html).not.toContain('data-site-icon="fallback"');
    expect(html).not.toContain("<img");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("supports aliases and subdomains (gmail, drive, youtube short links)", () => {
    const gmail = renderToStaticMarkup(createElement(SiteAvatar, { url: "https://gmail.com", title: "Mail" }));
    expect(gmail).toContain('data-site-icon="google"');
    const drive = renderToStaticMarkup(createElement(SiteAvatar, { url: "https://drive.google.com/file", title: "Drive" }));
    expect(drive).toContain('data-site-icon="googledrive"');
    const yt = renderToStaticMarkup(createElement(SiteAvatar, { url: "https://youtu.be/abc", title: "YouTube" }));
    expect(yt).toContain('data-site-icon="youtube"');
  });

  it.each([
    "https://google.com.evil.test/login",
    "https://evil-google.com",
    "https://google.evil.com",
    "https://paypa1.com",
    "https://xn--google.com",
    "https://paypal.com.evil.test",
    "https://8.8.8.8"
  ])("falls back to the colored initial for spoofed domain %s", (url) => {
    const html = renderToStaticMarkup(createElement(SiteAvatar, { url, title: "Google", size: 32 }));
    expect(html).toContain('data-site-icon="fallback"');
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("<img");
    expect(html).toContain(">G<");
    expect(html).toMatch(/background-color:#[0-9A-Fa-f]{6}14/);
  });

  it.each([
    ["https://angular.dev", "Angular"],
    ["https://getbootstrap.com", "Bootstrap"],
    ["https://php.net", "PHP"],
    ["https://ruby-lang.org", "Ruby"],
    ["https://rust-lang.org", "Rust"],
    ["https://debian.org", "Debian"],
    ["https://getmonero.org", "Monero"],
    ["https://letsencrypt.org", "Let's Encrypt"]
  ])("falls back to the colored initial for excluded non-CC0 brand %s", (url, title) => {
    const html = renderToStaticMarkup(createElement(SiteAvatar, { url, title, size: 32 }));
    expect(html).toContain('data-site-icon="fallback"');
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("<img");
    expect(html).toContain(`>${title[0].toUpperCase()}<`);
    expect(html).toMatch(/background-color:#[0-9A-Fa-f]{6}14/);
  });

  it("keeps the public notice byte-identical to the package notice", () => {
    const notice = fs.readFileSync(path.resolve(import.meta.dirname, "../../../../../../packages/site-icons/NOTICE.md"), "utf8");
    const publicNotice = fs.readFileSync(path.resolve(import.meta.dirname, "../../../../public/site-icons-notice.txt"), "utf8");
    expect(publicNotice).toBe(notice);
  });

  it("falls back to a gray initial when URL is missing or empty", () => {
    for (const url of [undefined, ""]) {
      const html = renderToStaticMarkup(createElement(SiteAvatar, { url, title: "Notes", size: 32 }));
      expect(html).toContain('data-site-icon="fallback"');
      expect(html).toContain(">N<");
      expect(html).toContain("#6B7280");
    }
    const emptyTitle = renderToStaticMarkup(createElement(SiteAvatar, { title: "" }));
    expect(emptyTitle).toContain(">?<");
  });

  it("wires the avatar into entry list (including quick search results) and entry detail", () => {
    const dir = path.resolve(import.meta.dirname);
    const listSrc = fs.readFileSync(path.join(dir, "EntryListPane.tsx"), "utf8");
    const detailSrc = fs.readFileSync(path.join(dir, "EntryDetailPane.tsx"), "utf8");
    expect(listSrc).toContain('import { SiteAvatar } from "./SiteAvatar";');
    expect(listSrc).toContain("const filtered = normalized");
    expect(listSrc).toContain("groupEntries(sortEntries(filtered, sortMode))");
    expect(listSrc).toContain("<SiteAvatar");
    expect(listSrc).toContain("url={primaryUrl(entry)}");
    expect(detailSrc).toContain('import { SiteAvatar } from "./SiteAvatar";');
    expect(detailSrc).toContain("<SiteAvatar");
    expect(detailSrc).toContain('testId="detail-site-avatar"');
  });

  it("keeps the icon path local: no external endpoint/fetch in runtime files", () => {
    const runtimeFiles = [
      path.resolve(import.meta.dirname, "SiteAvatar.tsx"),
      path.resolve(import.meta.dirname, "../../../../../../packages/site-icons/src/index.ts"),
      path.resolve(import.meta.dirname, "../../../../../../packages/site-icons/src/generated.ts")
    ];
    for (const file of runtimeFiles) {
      const src = fs.readFileSync(file, "utf8");
      expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|new Image|sendBeacon/);
      if (file.endsWith("generated.ts")) {
        expect(src).not.toMatch(/https?:\/\//);
      }
    }
  });
});
