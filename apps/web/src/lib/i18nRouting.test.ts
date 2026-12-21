import { describe, expect, it } from "vitest";
import { blogLangHref, localizedPath } from "./i18nRouting";

describe("localizedPath", () => {
  it("maps the hub pages in both directions", () => {
    expect(localizedPath("/delete-account", "fr")).toBe("/fr/supprimer-compte");
    expect(localizedPath("/fr/supprimer-compte", "en")).toBe("/delete-account");
  });

  it("keeps the service segment on utility sub-pages", () => {
    expect(localizedPath("/delete-account/google", "fr")).toBe("/fr/supprimer-compte/google");
    expect(localizedPath("/forgot-password/twitter", "fr")).toBe("/fr/mot-de-passe-oublie/twitter");
    expect(localizedPath("/fr/supprimer-compte/google", "en")).toBe("/delete-account/google");
    expect(localizedPath("/fr/mot-de-passe-oublie/twitter", "en")).toBe("/forgot-password/twitter");
  });

  it("does not map a path that only shares a prefix", () => {
    expect(localizedPath("/delete-accounts", "fr")).toBe("/fr/delete-accounts");
  });

  it("sends every blog path to the French list filter, never to /fr/blog", () => {
    expect(localizedPath("/blog", "fr")).toBe("/blog?lang=fr");
    expect(localizedPath("/blog/bitwarden-vs-vaultwarden", "fr")).toBe("/blog?lang=fr");
    expect(localizedPath("/fr/blog", "fr")).toBe("/blog?lang=fr");
    expect(localizedPath("/fr/blog/bitwarden-vs-vaultwarden", "fr")).toBe("/blog?lang=fr");
  });

  it("builds the blog switch in both directions", () => {
    expect(blogLangHref("fr")).toBe("/blog?lang=fr");
    expect(blogLangHref("en")).toBe("/blog?lang=en");
  });

  it("keeps an English blog path unchanged when the target is English", () => {
    expect(localizedPath("/blog", "en")).toBe("/blog");
    expect(localizedPath("/blog/bitwarden-vs-vaultwarden", "en")).toBe(
      "/blog/bitwarden-vs-vaultwarden"
    );
  });

  it("still maps translated pages to fr", () => {
    expect(localizedPath("/forgot-password", "fr")).toBe("/fr/mot-de-passe-oublie");
  });

  it("falls back to the locale prefix for other pages", () => {
    expect(localizedPath("/pricing", "fr")).toBe("/fr/pricing");
    expect(localizedPath("/", "fr")).toBe("/fr");
    expect(localizedPath("/fr", "en")).toBe("/");
  });
});
