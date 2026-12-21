import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const state = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: any) => React.createElement("a", props, children)
}));
vi.mock("@/context/LocaleContext", () => ({
  useLocale: () => ({ locale: state.locale, setLocale: vi.fn(), t: (key: string) => key })
}));

import { LandingFooter } from "../landing/LandingFooter";
import { ORGANIZATION_LINKS, ORGANIZATION_SAME_AS_URLS } from "@/lib/organizationSameAs";

/**
 * P2.3 rule: the Organization `sameAs` block is a mirror of the DOM. Every URL
 * declared there must be a visible anchor of the page that carries the JSON-LD,
 * which is every page: the root layout emits the Organization node, and both
 * footer variants ship on marketing and blog pages.
 */
describe("Organization sameAs mirrors a visible footer link", () => {
  for (const locale of ["en", "fr"] as const) {
    for (const variant of ["full", "compact"] as const) {
      it(`renders every declared profile URL in the ${variant} footer (${locale})`, () => {
        state.locale = locale;
        const html = renderToStaticMarkup(React.createElement(LandingFooter, { variant }));
        for (const url of ORGANIZATION_SAME_AS_URLS) {
          expect(html, `missing anchor for ${url}`).toContain(`href="${url}"`);
        }
      });
    }
  }

  it("declares no duplicate URL and no dead Firefox listing", () => {
    expect(new Set(ORGANIZATION_SAME_AS_URLS).size).toBe(ORGANIZATION_SAME_AS_URLS.length);
    expect(ORGANIZATION_SAME_AS_URLS.some((url) => new URL(url).hostname === "addons.mozilla.org")).toBe(false);
  });

  it("labels every entry and points to an https origin", () => {
    for (const link of ORGANIZATION_LINKS) {
      expect(link.label.length).toBeGreaterThan(0);
      expect(link.href).toMatch(/^https:\/\//);
    }
  });
});
