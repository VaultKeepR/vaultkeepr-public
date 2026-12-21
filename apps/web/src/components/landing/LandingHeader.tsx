"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { useLocale } from "@/context/LocaleContext";
import { Languages, ArrowUpRight, Menu, X } from "lucide-react";
import { getVaultOrigin } from "@/lib/siteHost";
import { localizedPath } from "@/lib/i18nRouting";

interface LandingHeaderProps {
  vaultAppOrigin?: string;
  onPasskeyLogin?: (address: string) => void;
  langSwitchHref?: string;
  /**
   * Language the switch points at, when the pathname cannot tell: the blog
   * filter keeps the English path (/blog) while showing French posts, so
   * `/blog?lang=fr` must offer the English switch, not another FR link.
   */
  langSwitchTarget?: "en" | "fr";
}

/**
 * Sticky marketing nav (design spec §2.1): 64px, translucent crimson, real
 * localized hrefs, logo untouched. Above 1020px the links are inline; below,
 * the complete link set moves into the burger menu — no navigation is lost.
 */
export function LandingHeader({ langSwitchHref, langSwitchTarget }: LandingHeaderProps) {
  const { locale, t } = useLocale();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const targetLocale = langSwitchTarget ?? (locale === "fr" ? "en" : "fr");
  const localeSwitchHref = langSwitchHref ?? localizedPath(pathname ?? "/", targetLocale);
  const base = pathname === "/landing" ? "/landing" : locale === "fr" ? "/fr" : "/";
  const closeMenu = () => setMenuOpen(false);

  const links = [
    { label: t("landing.navHow"), href: `${base}#how-it-works` },
    { label: t("landing.navFeatures"), href: `${base}#features` },
    { label: t("landing.footerComparisons"), href: locale === "fr" ? "/fr/compare" : "/compare" },
    { label: t("landing.navPremium"), href: locale === "fr" ? "/fr/premium" : "/premium" },
    { label: t("landing.navDownload"), href: locale === "fr" ? "/fr/download" : "/download" },
    { label: t("landing.navBlog"), href: "/blog" },
  ];

  // aria-current only on real routes: hash links are in-page, never "the page".
  const current = (href: string) =>
    href.includes("#") ? undefined : pathname === href || pathname?.startsWith(`${href}/`) ? "page" : undefined;

  return (
    <header className="vk-nav">
      <div className="vk-nav-inner">
        <Link href={base} aria-label={APP_NAME} className="vk-logo">
          <Logo size={34} className="rounded-xl shadow-lg shadow-black/40" />
          <span className="hidden sm:inline">{APP_NAME}</span>
        </Link>

        <nav className="vk-nav-links flex-nowrap justify-end" aria-label="Main">
          {links.map((link) => (
            <Link key={link.href} href={link.href} aria-current={current(link.href)}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="vk-nav-cta">
          <a
            href={localeSwitchHref}
            hrefLang={targetLocale}
            className="vk-lang"
            title={locale === "fr" ? t("landing.langSwitchToEn") : t("landing.langSwitchToFr")}
            aria-label={
              // The accessible name must contain the visible text ("EN"/"FR"),
              // otherwise axe reports label-content-name-mismatch.
              locale === "fr"
                ? `EN — ${t("landing.langSwitchToEn")}`
                : `FR — ${t("landing.langSwitchToFr")}`
            }
          >
            <Languages className="w-4 h-4 shrink-0" strokeWidth={2} />
            {/* Label the TARGET language: on a French page the control reads
                "EN" because clicking it goes to English. */}
            <span className="tabular-nums">
              {" "}
              {targetLocale.toUpperCase()}
            </span>
          </a>
          <a
            href={getVaultOrigin()}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="landing-open-app"
            className="vk-btn vk-btn-primary vk-btn-sm"
          >
            {t("landing.navOpenApp")}
            <ArrowUpRight className="w-3.5 h-3.5 opacity-90 hidden sm:block" strokeWidth={2.5} />
          </a>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? t("landing.navMenuClose") : t("landing.navMenuOpen")}
            className="vk-burger"
          >
            {menuOpen ? <X className="w-5 h-5" strokeWidth={2} /> : <Menu className="w-5 h-5" strokeWidth={2} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-menu" className="vk-mobile-menu" aria-label="Main">
          {links.map((link) => (
            <Link key={link.href} href={link.href} onClick={closeMenu} aria-current={current(link.href)}>
              {link.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}