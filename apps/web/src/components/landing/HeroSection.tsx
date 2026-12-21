"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useLocale } from "@/context/LocaleContext";

interface HeroSectionProps {
  ctaHref?: string;
}

/**
 * Landing hero (design spec §3, §4.1): eyebrow pill with the coral dot, H1 at
 * the display scale with "Zero-Knowledge" in coral, tag badges, pill CTAs, and
 * the REAL app screenshot inside the floating device frame.
 *
 * Copy comes from the existing i18n keys — the design only changes the layout.
 * `--hd` carries the cascade delays the CSS consumes (hero-in transition).
 */
export function HeroSection({ ctaHref = "/download" }: HeroSectionProps) {
  const { locale, t } = useLocale();

  // Both locales keep "Zero-Knowledge" inside heroH1Main: styling that word in
  // coral is the design, the sentence itself stays untouched. If a future copy
  // change drops the word, the split degrades to plain text.
  const main = t("landing.heroH1Main");
  const [before, after] = main.split("Zero-Knowledge");

  const selfHostedHref = locale === "fr" ? "/fr/auto-heberge" : "/self-hosted";
  const agentMandatesHref =
    locale === "fr"
      ? "https://docs.vaultkeepr.xyz/fr/docs/mandat-agent"
      : "https://docs.vaultkeepr.xyz/docs/agent-mandate";

  return (
    <section className="vk-hero" id="hero">
      <div className="vk-hero-bg" aria-hidden />

      <div className="vk-container vk-hero-inner">
        <p className="vk-hero-eyebrow vk-hero-in vk-shine" style={{ "--hd": "0.15s" } as CSSProperties}>
          <span className="vk-dot" aria-hidden />
          {t("landing.heroEyebrow")}
        </p>

        <h1 className="vk-hero-in" style={{ "--hd": "0.15s" } as CSSProperties}>
          {t("landing.heroH1Prefix")} {before}
          <em>Zero-Knowledge</em>
          {after}
        </h1>

        <p className="vk-hero-sub vk-hero-in" style={{ "--hd": "0.3s" } as CSSProperties}>
          {t("landing.heroSubtitle")}
        </p>

        <p
          className="vk-hero-sub vk-hero-in"
          style={{ "--hd": "0.36s" } as CSSProperties}
          data-testid="hero-answer"
        >
          {t("landing.heroAnswer")}
        </p>

        <div
          className="vk-hero-badges vk-hero-in"
          style={{ "--hd": "0.42s" } as CSSProperties}
        >
          <span className="vk-tag-mono">{t("landing.heroPill1")}</span>
          <span className="vk-tag-mono">{t("landing.heroPill2")}</span>
          <Link className="vk-tag-mono" href={selfHostedHref}>
            {t("landing.heroPill3")}
          </Link>
          <Link className="vk-tag-mono" href={agentMandatesHref}>
            {t("landing.heroPill4")}
          </Link>
        </div>

        <div className="vk-hero-ctas vk-hero-in" style={{ "--hd": "0.54s" } as CSSProperties}>
          <a className="vk-btn vk-btn-primary vk-shine" href={ctaHref}>
            {t("landing.heroCtaDetailed")}
          </a>
          <a className="vk-btn vk-btn-ghost" href="#how-it-works">
            {t("landing.heroSecondaryCta")} ↓
          </a>
        </div>

        <figure className="vk-hero-visual vk-hero-in" style={{ "--hd": "0.66s" } as CSSProperties}>
          <div className="vk-device-glow" aria-hidden />
          <div className="vk-device-float">
            <div className="vk-device">
              {/* Plain <img>, not next/image: the optimizer generates the
                  variant on first request (2.2 s on Slow 4G in Lighthouse) and
                  Cloudflare cannot cache that URL safely because Next varies
                  the output format on Accept. The source is already a 30 KB
                  WebP at the exact display size. */}
              <img
                src="/screenshots/ios-sc2.webp"
                alt={t("landing.appshotCaption")}
                width={540}
                height={1171}
                fetchPriority="high"
                decoding="async"
              />
            </div>
          </div>
          <figcaption className="vk-hero-note">{t("landing.appshotCaption")} · iPhone</figcaption>
        </figure>
      </div>
    </section>
  );
}