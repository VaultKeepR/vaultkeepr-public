"use client";

import { useLocale } from "@/context/LocaleContext";

interface CTASectionProps {
  ctaHref?: string;
}

/**
 * Final CTA (design spec §4.1): centered, coral radial glow rising from the
 * bottom edge. Copy unchanged; the logo badge of the previous version is gone —
 * the validated mockup keeps the block to headline, line and button.
 */
export function CTASection({ ctaHref = "/download" }: CTASectionProps) {
  const { t } = useLocale();

  return (
    <section className="vk-final">
      <div className="vk-container">
        <div className="vk-final-inner vk-reveal">
          <h2>{t("landing.ctaTitle")}</h2>
          <p>{t("landing.ctaSubtitle")}</p>
          <a className="vk-btn vk-btn-primary" href={ctaHref}>
            {t("landing.ctaButton")}
          </a>
        </div>
      </div>
    </section>
  );
}