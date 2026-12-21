"use client";

import Link from "next/link";
import { useLocale } from "@/context/LocaleContext";

interface FeatureRow {
  titleKey: string;
  code: string;
  descKey: string;
  premium: boolean;
  /** Optional in-card link, used by the import card to reach the migration pages. */
  link?: { hrefKey: "en" | "fr"; label: string };
}

/**
 * Feature cards (design spec §4.1): three columns plus one wide premium card,
 * each naming the actual technology instead of a superlative. The long tail
 * still lives on /features and /compare.
 */
export function FeaturesSection() {
  const { locale, t } = useLocale();

  const rows: FeatureRow[] = [
    { titleKey: "landing.feat6Title", code: "XChaCha20-Poly1305 · Argon2id", descKey: "landing.feat6Desc", premium: false },
    { titleKey: "landing.feat2Title", code: "Smart Account identity", descKey: "landing.feat2Desc", premium: false },
    { titleKey: "landing.feat19Title", code: "breach scan · reuse · strength", descKey: "landing.feat19Desc", premium: false },
    { titleKey: "landing.feat7Title", code: "Chrome · iOS · Android · CLI", descKey: "landing.feat7Desc", premium: false },
    { titleKey: "landing.feat8Title", code: "Bitwarden · CSV · JSON", descKey: "landing.feat8Desc", premium: false, link: { hrefKey: "en", label: "landing.feat8Link" } },
    { titleKey: "landing.featPersonalNodeTitle", code: "IPFS · IPNS · P2P", descKey: "landing.featPersonalNodeDesc", premium: false },
    { titleKey: "landing.feat11Title", code: "3-of-5 shares", descKey: "landing.feat11Desc", premium: true },
  ];

  const badge = (premium: boolean) => (
    <span className={`vk-badge ${premium ? "vk-badge--premium" : "vk-badge--free"}`}>
      {premium ? "Premium" : "Free"}
    </span>
  );

  return (
    <section className="vk-sect" id="features">
      <div className="vk-container">
        <div className="vk-section-head vk-reveal">
          <span className="vk-label">{t("landing.navFeatures")}</span>
          <h2>{t("landing.featuresTitle")}</h2>
        </div>

        <div className="vk-features-grid" data-stagger>
          {rows.map((row) => {
            const { titleKey, code, descKey, premium } = row;
            return premium ? (
              <article className="vk-feature vk-feature--wide vk-reveal" key={titleKey}>
                <div className="vk-feature-body">
                  <div className="vk-feature-head">
                    <h3>{t(titleKey)}</h3>
                    {badge(true)}
                  </div>
                  <span className="vk-tag-mono">{code}</span>
                  <p>{t(descKey)}</p>
                </div>
              </article>
            ) : (
              <article className="vk-feature vk-reveal" key={titleKey}>
                <div className="vk-feature-head">
                  <h3>{t(titleKey)}</h3>
                  {badge(false)}
                </div>
                <span className="vk-tag-mono">{code}</span>
                <p>{t(descKey)}</p>
                {row.link && (
                  <Link
                    href={locale === "fr" ? "/fr/migrate/1password" : "/migrate/1password"}
                    className="text-sm font-semibold text-vk-accent hover:underline"
                  >
                    {t(row.link.label)}
                  </Link>
                )}
              </article>
            );
          })}
        </div>

        <p className="vk-also vk-reveal">
          {t("landing.featuresAlso")}{" "}
          <Link href={locale === "fr" ? "/fr/compare" : "/compare"}>
            {t("landing.featuresCompareLink")}
          </Link>
          {" · "}
          <Link href={locale === "fr" ? "/fr/premium" : "/premium"}>
            {t("landing.featuresPremiumLink")}
          </Link>
        </p>
      </div>
    </section>
  );
}