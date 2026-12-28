import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/headers", () => ({
  headers: async () => ({ get: () => undefined })
}));
vi.mock("@/components/landing/LandingHeader", () => ({ LandingHeader: () => null }));
vi.mock("@/components/landing/LandingFooter", () => ({ LandingFooter: () => null }));
vi.mock("@/components/site/RevealRuntime", () => ({ RevealRuntime: () => null }));
vi.mock("@/components/site/Toc", () => ({ Toc: () => null }));

import SecurityPage from "@/app/security/page";
import SecurityFrPage from "@/app/fr/security/page";

const originalSecurityEmail = process.env.NEXT_PUBLIC_SECURITY_EMAIL;

describe("security pages: vulnerability report intake", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SECURITY_EMAIL;
  });

  afterAll(() => {
    if (originalSecurityEmail === undefined) delete process.env.NEXT_PUBLIC_SECURITY_EMAIL;
    else process.env.NEXT_PUBLIC_SECURITY_EMAIL = originalSecurityEmail;
  });

  it("renders the explicit email intake and mailto link on the English page", async () => {
    const html = renderToStaticMarkup(await SecurityPage());

    expect(html).toContain("Send vulnerability reports by email to");
    expect(html).toContain('href="mailto:security@vaultkeepr.xyz?subject=Security%20report%20%7C%20VaultKeepR"');
    expect(html).toContain(">security@vaultkeepr.xyz</a>");
    expect(html).toContain("C3B9 0A94 7B7E F1BF BEF5 6BD9 E4A2 D06E 0A66 29B7");
    expect(html).toContain("Last updated: December 2026");
    expect(html).not.toContain("contact channels described in our");
    expect(html).not.toContain("If you cannot use email");
    expect(html).not.toContain("contact channel referenced in the Privacy Policy");
  });

  it("renders the explicit email intake and mailto link on the French page", async () => {
    const html = renderToStaticMarkup(await SecurityFrPage());

    expect(html).toContain("Envoyez vos signalements de vulnérabilité par e-mail à");
    expect(html).toContain('href="mailto:security@vaultkeepr.xyz?subject=Rapport%20s%C3%A9curit%C3%A9%20%7C%20VaultKeepR"');
    expect(html).toContain(">security@vaultkeepr.xyz</a>");
    expect(html).toContain("C3B9 0A94 7B7E F1BF BEF5 6BD9 E4A2 D06E 0A66 29B7");
    expect(html).toContain("Dernière mise à jour : décembre 2026");
    expect(html).not.toContain("canaux indiqués dans notre");
  });
});
