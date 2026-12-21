"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";

/**
 * Two plans (design spec §4.1): glass cards, the premium one carrying the coral
 * border and gradient, coral bullet dots instead of check icons. CTA copy, plan
 * names, prices and feature lists all come from the existing i18n keys.
 */
export function MiniPricing() {
  const { locale, t } = useLocale();
  const downloadHref = locale === "fr" ? "/fr/download" : "/download";
  const pricingHref = locale === "fr" ? "/fr/pricing" : "/pricing";

  const features = (keys: string[]) =>
    keys.map((key) => (
      <li key={key}>
        <span>{t(`landing.${key}`)}</span>
      </li>
    ));

  return (
    <section id="pricing" className="vk-sect">
      <div className="vk-container">
        <div className="vk-section-head vk-reveal" style={{ margin: "0 auto 52px", textAlign: "center" }}>
          <h2>{t("landing.miniPricingTitle")}</h2>
          <p>{t("landing.miniPricingSubtitle")}</p>
        </div>

        <div className="vk-pricing-grid" data-stagger>
          <article className="vk-plan vk-reveal">
            <div className="vk-plan-head">
              <span className="vk-plan-name">{t("landing.miniPricingFreeTitle")}</span>
              <span className="vk-badge vk-badge--free">Free</span>
            </div>
            <div className="vk-plan-price">
              <span className="amount">{t("landing.miniPricingFreePrice")}</span>
              <span className="period">{t("landing.miniPricingFreePeriod")}</span>
            </div>
            <ul>
              {features([
                "miniPricingFreeFeat1",
                "miniPricingFreeFeat2",
                "miniPricingFreeFeat3",
                "miniPricingFreeFeat4",
                "miniPricingFreeFeat5",
              ])}
            </ul>
            <Link href={downloadHref} className="vk-btn vk-btn-ghost">
              {t("landing.miniPricingFreeCta")} <ArrowRight className="w-4 h-4" />
            </Link>
          </article>

          <article className="vk-plan vk-plan--premium vk-reveal">
            <div className="vk-plan-head">
              <span className="vk-plan-name">{t("landing.miniPricingPremiumTitle")}</span>
              <span className="vk-badge vk-badge--premium">Premium</span>
            </div>
            <div className="vk-plan-price">
              <span className="amount">{t("landing.miniPricingPremiumPrice")}</span>
              <span className="period">{t("landing.miniPricingPremiumPeriod")}</span>
            </div>
            <ul>
              {features([
                "miniPricingPremiumFeat1",
                "miniPricingPremiumFeat2",
                "miniPricingPremiumFeat3",
                "miniPricingPremiumFeat4",
                "miniPricingPremiumFeat5",
                "miniPricingPremiumFeat6",
              ])}
            </ul>
            <Link href={pricingHref} className="vk-btn vk-btn-primary">
              {t("landing.miniPricingPremiumCta")} <ArrowRight className="w-4 h-4" />
            </Link>
          </article>
        </div>

        <p className="vk-pricing-foot vk-reveal">
          <Link className="vk-link" href={pricingHref}>
            {t("landing.miniPricingCompareAll")} →
          </Link>
        </p>
      </div>
    </section>
  );
}