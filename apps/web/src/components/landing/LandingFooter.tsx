"use client";

import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { ContactFooterModal } from "@/components/landing/ContactFooterModal";
import { SocialFooterIcons } from "@/components/landing/SocialFooterIcons";
import { OrganizationLinks } from "@/components/site/OrganizationLinks";
import { LotsDirectoryBadge } from "@/components/site/LotsDirectoryBadge";
import { VAULT_KEEPER_GITHUB_URL } from "@/lib/socialUrls";
import { useLocale } from "@/context/LocaleContext";
import { siteCopy } from "@/lib/siteCopy";

/**
 * Site footer, two shapes from the design spec §2.6:
 * - full: brand column + Product / Resources / Company / Open source, then the
 *   copyright line with Terms · Privacy (landing, blog index, legal pages);
 * - compact: a single line (blog post).
 * Every href stays the localized real one; the mockups' absolute URLs were only
 * there to make the files standalone.
 */
export function LandingFooter({ variant = "full" }: { variant?: "full" | "compact" }) {
  const { locale, t } = useLocale();
  const copy = siteCopy[locale];

  const termsHref = locale === "fr" ? "/fr/terms" : "/terms";
  const privacyHref = locale === "fr" ? "/fr/privacy" : "/privacy";
  const docsHref = locale === "fr" ? "https://docs.vaultkeepr.xyz/fr/docs" : "https://docs.vaultkeepr.xyz/docs";
  const securityHref = locale === "fr" ? "/fr/security" : "/security";
  const pricingHref = locale === "fr" ? "/fr/pricing" : "/pricing";
  const downloadHref = locale === "fr" ? "/fr/download" : "/download";
  const compareHref = locale === "fr" ? "/fr/compare" : "/compare";
  const blogHref = "/blog";
  const changelogHref = locale === "fr" ? "https://docs.vaultkeepr.xyz/fr/changelog" : "https://docs.vaultkeepr.xyz/changelog";
  const faqHref = locale === "fr" ? "https://docs.vaultkeepr.xyz/fr/faq" : "https://docs.vaultkeepr.xyz/faq";
  const pmHref = locale === "fr" ? "/fr/gestionnaire-mots-de-passe" : "/password-manager";
  const aboutHref = locale === "fr" ? "/fr/about" : "/about";
  const supportHref = locale === "fr" ? "/fr/support" : "/support";
  const strengthHref = locale === "fr" ? "/fr/testeur-robustesse-mot-de-passe" : "/password-strength-checker";

  const groups = [
    {
      label: copy.footerProduct,
      links: [
        { label: t("landing.footerDownload"), href: downloadHref },
        { label: t("landing.footerComparisons"), href: compareHref },
        { label: t("landing.footerPricing"), href: pricingHref },
        { label: t("landing.footerChangelog"), href: changelogHref, external: true },
        { label: "Blog", href: blogHref },
      ],
    },
    {
      label: copy.footerResources,
      links: [
        { label: t("landing.footerDocs"), href: docsHref, external: true },
        { label: "FAQ", href: faqHref, external: true },
        // On-site migration hub since 2026-12-10: an internal link the crawler
        // can follow. The full docs catalogue stays one click away from the hub.
        { label: locale === "fr" ? "Migrer" : "Migrate", href: locale === "fr" ? "/fr/migrate" : "/migrate" },
        { label: locale === "fr" ? "Gestionnaire de mots de passe" : "Password Manager", href: pmHref },
        { label: locale === "fr" ? "Tester un mot de passe" : "Test password strength", href: strengthHref },
      ],
    },
    {
      label: copy.footerCompany,
      links: [
        { label: t("landing.footerSecurity"), href: securityHref },
        { label: t("landing.footerAbout"), href: aboutHref },
        { label: "Support", href: supportHref },
      ],
    },
    {
      label: copy.footerOpenSource,
      links: [
        { label: "vaultkeepr-public", href: VAULT_KEEPER_GITHUB_URL, external: true },
        { label: locale === "fr" ? "Politique de sécurité" : "Security policy", href: securityHref },
      ],
    },
  ];

  const copyright = `© ${new Date().getFullYear()} ${APP_NAME}. ${t("landing.footerCopyright")}`;

  if (variant === "compact") {
    return (
      <footer className="vk-foot vk-foot--compact">
        <div className="vk-container">
          <OrganizationLinks locale={locale} variant="compact" />
          <div className="vk-foot-bottom">
            <span>{copyright}</span>
            <LotsDirectoryBadge />
            <span>
              <Link href={blogHref}>Blog</Link>
              <span className="sep">·</span>
              <a href={docsHref}>Documentation</a>
              <span className="sep">·</span>
              <a href={VAULT_KEEPER_GITHUB_URL} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
            </span>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="vk-foot">
      <div className="vk-container">
        <div className="vk-foot-grid">
          <div className="vk-foot-brand">
            <Link href={locale === "fr" ? "/fr" : "/"} aria-label={APP_NAME} className="vk-logo">
              <Logo size={34} className="rounded-xl shadow-lg shadow-black/40" />
              <span>{APP_NAME}</span>
            </Link>
            <p>{t("landing.heroEyebrow")}</p>
            <SocialFooterIcons />
            <OrganizationLinks locale={locale} variant="full" />
            <LotsDirectoryBadge />
          </div>

          {groups.map((group) => (
            <div className="vk-foot-col" key={group.label}>
              <h4>{group.label}</h4>
              <ul>
                {group.links.map((link) =>
                  "external" in link && link.external ? (
                    <li key={link.href}>
                      <a href={link.href} target="_blank" rel="noopener noreferrer">
                        {link.label}
                      </a>
                    </li>
                  ) : (
                    <li key={link.href}>
                      <Link href={link.href}>{link.label}</Link>
                    </li>
                  ),
                )}
                {group.label === copy.footerCompany ? (
                  <li>
                    <ContactFooterModal className="cursor-pointer" />
                  </li>
                ) : null}
              </ul>
            </div>
          ))}
        </div>

        <div className="vk-foot-bottom">
          <span>{copyright}</span>
          <span>
            <Link href={termsHref}>{t("landing.footerTerms")}</Link>
            <span className="sep">·</span>
            <Link href={privacyHref}>{t("landing.footerPrivacy")}</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}