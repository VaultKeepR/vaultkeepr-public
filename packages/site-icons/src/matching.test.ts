import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  AVATAR_COLORS,
  DOMAIN_TO_ICON,
  HOST_TO_ICON,
  SITE_ICONS,
  extractDomain,
  extractHostname,
  findIconSlug,
  getAvatarColor,
  getInitial,
  getRegistrableDomain,
  getSiteIcon
} from "./index";

const EXCLUDED_NON_CC0_SLUGS = [
  "angular",
  "bootstrap",
  "debian",
  "deno",
  "fedora",
  "javascript",
  "keycloak",
  "letsencrypt",
  "monero",
  "openjdk",
  "php",
  "ruby",
  "rust",
  "storybook",
  "vivaldi",
  "webpack",
  "yarn"
] as const;

const EXCLUDED_NON_CC0_HOSTS = [
  "angular.dev",
  "angular.io",
  "getbootstrap.com",
  "debian.org",
  "deno.com",
  "deno.land",
  "fedora.org",
  "fedoraproject.org",
  "javascript.com",
  "keycloak.org",
  "letsencrypt.org",
  "getmonero.org",
  "monero.org",
  "openjdk.org",
  "php.net",
  "ruby-lang.org",
  "rust-lang.org",
  "storybook.js.org",
  "vivaldi.com",
  "webpack.js.org",
  "yarnpkg.com"
] as const;

describe("bundled icon set", () => {
  it("contains about 300 deduplicated icons and domain mappings", () => {
    const count = Object.keys(SITE_ICONS).length;
    expect(count).toBe(303);
    expect(Object.keys(DOMAIN_TO_ICON).length).toBe(784);
    expect(Object.keys(HOST_TO_ICON).length).toBe(33);
    expect(Object.keys(DOMAIN_TO_ICON).length).toBeGreaterThan(count);
    for (const [slug, entry] of Object.entries(SITE_ICONS)) {
      expect(entry[0]).toBeTruthy();
      expect(entry[1]).toBeTruthy();
      expect(entry[2].length).toBeGreaterThan(0);
      expect(entry[2][0][1]).toMatch(/^#[0-9a-fA-F]{3,8}$/);
      expect(slug).toMatch(/^[a-z0-9]+$/);
    }
    expect(new Set(Object.values(DOMAIN_TO_ICON)).size).toBeGreaterThan(50);
  });

  it("ships license/notice metadata and no runtime network endpoints", () => {
    const notice = fs.readFileSync(path.resolve(import.meta.dirname, "../NOTICE.md"), "utf8");
    expect(notice).toContain("Simple Icons");
    expect(notice).toContain("CC0 1.0");
    expect(notice).toContain("CC BY 4.0");
    expect(notice).toContain("Font Awesome Free by @fontawesome");
    expect(notice).toContain("Excluded non-CC0 Simple Icons brands");
    expect(notice).toContain("Angular");
    expect(notice).toContain("CC-BY-NC-4.0");
    expect(notice).toContain("trademarks");
    const generated = fs.readFileSync(path.resolve(import.meta.dirname, "generated.ts"), "utf8");
    const matching = fs.readFileSync(path.resolve(import.meta.dirname, "index.ts"), "utf8");
    const generator = fs.readFileSync(path.resolve(import.meta.dirname, "../../../scripts/generate-site-icons.mjs"), "utf8");
    expect(generated).not.toMatch(/https?:\/\//);
    expect(matching).not.toMatch(/\bfetch\s*\(|XMLHttpRequest/);
    expect(generator).toContain("excludedNonCC0");
    expect(generator).toContain("if (simpleLicense && simpleLicense !== \"CC0-1.0\") return null;");
  });

  it("removes every non-CC0 Simple Icons brand from data, mappings and runtime matching", () => {
    const generated = fs.readFileSync(path.resolve(import.meta.dirname, "generated.ts"), "utf8");
    const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const slug of EXCLUDED_NON_CC0_SLUGS) {
      expect(SITE_ICONS[slug]).toBeUndefined();
      expect(Object.values(DOMAIN_TO_ICON)).not.toContain(slug);
      expect(Object.values(HOST_TO_ICON)).not.toContain(slug);
      expect(generated).not.toMatch(new RegExp(`^  "${slug}":`, "m"));
      expect(generated).not.toMatch(new RegExp(`: "${slug}"`, "m"));
    }
    for (const host of EXCLUDED_NON_CC0_HOSTS) {
      expect(DOMAIN_TO_ICON[host]).toBeUndefined();
      expect(HOST_TO_ICON[host]).toBeUndefined();
      expect(generated).not.toMatch(new RegExp(`^  "${escape(host)}":`, "m"));
      expect(findIconSlug(`https://${host}/login`)).toBeNull();
      expect(getSiteIcon(`https://${host}/login`)).toBeNull();
    }
    expect(getInitial("Angular")).toBe("A");
    expect(getInitial("Rust")).toBe("R");
    expect(AVATAR_COLORS).toContain(getAvatarColor("angular.dev"));
  });
});

describe("strict domain matching (web/iOS/Android shared)", () => {
  it.each([
    ["https://www.google.com/account", "google"],
    ["google.com", "google"],
    ["accounts.google.com", "google"],
    ["https://mail.google.com/mail/u/0", "google"],
    ["https://google.co.uk/search", "google"],
    ["https://www.google.com.br", "google"],
    ["https://gmail.com", "google"],
    ["https://googlemail.com", "google"],
    ["https://login.github.com/session", "github"],
    ["https://www.amazon.co.uk/gp/css", "amazon"],
    ["https://alexa.amazon.de", "amazon"],
    ["https://youtu.be/abc", "youtube"],
    ["https://outlook.com", "microsoft"],
    ["https://login.microsoftonline.com", "microsoft"],
    ["https://www.apple.com/fr", "apple"],
    ["https://wa.me/123", "whatsapp"],
    ["https://fb.me/x", "facebook"],
    ["https://t.co/x", "x"],
    ["https://drive.google.com/file", "googledrive"],
    ["https://maps.google.com", "googlemaps"],
    ["https://news.ycombinator.com", "ycombinator"],
    ["https://subdomain.example.org", null],
    ["https://example.com", null]
  ])("maps %s to %s", (url, expected) => {
    expect(findIconSlug(url)).toBe(expected);
  });

  it("accepts URL variants (port, path, query, uppercase, trailing dot, no scheme)", () => {
    expect(findIconSlug("github.com:443/login?x=1")).toBe("github");
    expect(findIconSlug("HTTPS://WWW.GITHUB.COM/Path")).toBe("github");
    expect(findIconSlug("https://github.com./login")).toBe("github");
    expect(findIconSlug("  https://github.com/login  ")).toBe("github");
    expect(findIconSlug("https://github.com:8443/a/b?c=d#e")).toBe("github");
  });

  it.each([
    "https://google.com.evil.test",
    "https://www.google.com.evil.test/login",
    "https://evil-google.com",
    "https://mygoogle.com",
    "https://google.evil.com",
    "https://google.evil.com/path",
    "https://notgoogle.com",
    "https://google.company",
    "https://xgoogle.com",
    "https://paypa1.com",
    "https://paypal.com.evil.test",
    "https://evil.com/google.com",
    "https://evil.com/?next=google.com",
    "https://google.com@evil.com",
    "https://user:pass@evil.com",
    "https://xn--google.com",
    "https://xn--gogle-9za.com",
    "https://xn--paypa1-9za.com",
    "https://gооgle.com",
    "https://xn--80ak6aa92e.com",
    "https://8.8.8.8",
    "http://[::1]",
    "http://localhost",
    "http://google.localhost",
    "http://intranet",
    "mailto:user@google.com",
    "javascript:alert('https://google.com')",
    "ftp://google.com",
    "data:text/html,https://google.com",
    "",
    "   ",
    "not a url google.com",
    null,
    undefined
  ])("does not map spoof/invalid input %s", (input) => {
    expect(findIconSlug(input)).toBeNull();
    expect(getSiteIcon(input)).toBeNull();
  });

  it("never uses naive suffix matching for registrable domains", () => {
    for (const host of Object.keys(DOMAIN_TO_ICON)) {
      if (host.includes(".")) {
        expect(findIconSlug(`https://not-${host}`)).toBeNull();
        expect(findIconSlug(`https://${host}.evil.test`)).toBeNull();
      }
    }
  });

  it("extracts eTLD+1 with multi-part public suffixes locally", () => {
    expect(getRegistrableDomain("https://a.b.example.co.uk/path")).toBe("example.co.uk");
    expect(getRegistrableDomain("https://www.amazon.com.br")).toBe("amazon.com.br");
    expect(getRegistrableDomain("https://shop.example.com.au")).toBe("example.com.au");
    expect(getRegistrableDomain("https://foo.example.co.jp")).toBe("example.co.jp");
    expect(getRegistrableDomain("https://google.com.evil.test")).toBe("evil.test");
    expect(getRegistrableDomain("https://localhost")).toBeNull();
    expect(extractHostname("https://WWW.Google.com./x")).toBe("www.google.com");
  });

  it("returns bundled icon parts and metadata", () => {
    const icon = getSiteIcon("https://www.google.com");
    expect(icon?.slug).toBe("google");
    expect(icon?.title).toBe("Google");
    expect(icon?.viewBox).toBe("0 0 24 24");
    expect(icon?.parts.length).toBeGreaterThan(0);
    expect(icon?.parts[0].d.length).toBeGreaterThan(10);
    expect(icon?.color).toMatch(/^#[0-9a-fA-F]{6}$/);
    const microsoft = getSiteIcon("https://outlook.com");
    expect(microsoft?.slug).toBe("microsoft");
    expect(microsoft?.title).toBe("Microsoft");
  });

  it("provides deterministic fallback initials and colors", () => {
    expect(getInitial("Dropbox")).toBe("D");
    expect(getInitial("")).toBe("?");
    expect(getInitial("éclair")).toBe("É");
    expect(extractDomain("https://www.credit-agricole.fr/login")).toBe("credit-agricole.fr");
    expect(extractDomain("https://www.google.com/x")).toBe("google.com");
    const a = getAvatarColor("google.com");
    const b = getAvatarColor("google.com");
    expect(a).toBe(b);
    expect(AVATAR_COLORS).toContain(a);
    expect(AVATAR_COLORS).toContain(getAvatarColor("unknown.example"));
  });
});
