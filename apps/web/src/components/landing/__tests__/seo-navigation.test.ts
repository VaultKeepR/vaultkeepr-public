import { beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({ locale: "en", pathname: "/", setLocale: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: any) => React.createElement("a", props, children) }));
vi.mock("@/context/LocaleContext", () => ({
  useLocale: () => ({ locale: state.locale, setLocale: state.setLocale, t: (key: string) => key })
}));
vi.mock("@/components/landing/ReceiptsSection", () => ({ ReceiptsSection: () => null }));
vi.mock("@/components/landing/FounderSection", () => ({ FounderSection: () => null }));
vi.mock("@/components/landing/HowItWorks", () => ({ HowItWorks: () => null }));
vi.mock("@/components/landing/FeaturesSection", () => ({ FeaturesSection: () => null }));
import { LandingHeader } from "../LandingHeader";
import { LandingFooter } from "../LandingFooter";
import { LandingFullPage } from "../LandingFullPage";

describe("crawlable localized landing navigation", () => {
  beforeEach(() => { state.locale = "en"; state.pathname = "/"; state.setLocale.mockClear(); });
  it("renders the language choice as an anchor to the equivalent locale", () => {
    const html = renderToStaticMarkup(React.createElement(LandingHeader));
    expect(html).toMatch(/<a[^>]*href="\/fr"[^>]*hrefLang="fr"/);
    state.locale = "fr"; state.pathname = "/fr/compare/bitwarden";
    const fr = renderToStaticMarkup(React.createElement(LandingHeader));
    expect(fr).toMatch(/<a[^>]*href="\/compare\/bitwarden"[^>]*hrefLang="en"/);
  });
  it("keeps French logo and section anchors on the French homepage", () => {
    state.locale = "fr"; state.pathname = "/fr/pricing";
    const html = renderToStaticMarkup(React.createElement(LandingHeader));
    expect(html).toMatch(/<a[^>]*href="\/fr"[^>]*aria-label="VaultKeepR"/);
    expect(html).toContain('href="/fr#how-it-works"');
    expect(html).toContain('href="/fr#features"');
    expect(html).not.toContain('href="/#features"');
  });
  it("links the trust and password-strength resources in the current locale", () => {
    for (const locale of ["en", "fr"]) {
      state.locale = locale;
      const html = renderToStaticMarkup(React.createElement(LandingFooter));
      const prefix = locale === "fr" ? "/fr" : "";
      expect(html).toContain(`href="${prefix}/about"`);
      expect(html).toContain(`href="${prefix}/support"`);
      expect(html).toContain(`href="${locale === "fr" ? "/fr/testeur-robustesse-mot-de-passe" : "/password-strength-checker"}"`);
    }
  });
  it("keeps both French primary calls to action on the French download page", () => {
    state.locale = "fr"; state.pathname = "/fr";
    const html = renderToStaticMarkup(React.createElement(LandingFullPage));
    expect(html).not.toContain('href="/download"');
    expect((html.match(/href="\/fr\/download"/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(html).not.toContain('href="/pricing"');
    expect((html.match(/href="\/fr\/pricing"/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
  it("does not wrap header controls inside the fixed-height mobile header", () => {
    const html = renderToStaticMarkup(React.createElement(LandingHeader));
    expect(html).not.toContain("flex-wrap justify-end");
    expect(html).toContain("flex-nowrap justify-end");
    expect(html).toMatch(/<span class="hidden sm:inline">VaultKeepR<\/span>/);
  });
});
