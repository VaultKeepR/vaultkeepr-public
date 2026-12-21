"use client";

import { useLocale } from "@/context/LocaleContext";

const SONAR_DASHBOARD =
  "https://sonarcloud.io/summary/new_code?id=VaultKeepR_vaultkeepr-public";
const CI_RUNS = "https://github.com/VaultKeepR/vaultkeepr-public/actions";
const SCORECARD = "https://scorecard.dev/viewer/?uri=github.com/VaultKeepR/vaultkeepr-public";
const RELEASES = "https://github.com/VaultKeepR/vaultkeepr-public/releases";

interface Receipt {
  numKey: string;
  textKey: string;
  checkKey: string;
  href: string;
  external: boolean;
}

/**
 * "Receipts, not promises" (design spec §4.1): four glass cards, mono numerals,
 * each claim linking to the thing itself. Numbers are re-measured at release
 * time (48h rule) and the copy lives in i18n so EN/FR stay in parity.
 */
export function ReceiptsSection() {
  const { t } = useLocale();

  const receipts: Receipt[] = [
    { numKey: "receipt1Num", textKey: "receipt1Text", checkKey: "receipt1Check", href: CI_RUNS, external: true },
    { numKey: "receipt2Num", textKey: "receipt2Text", checkKey: "receipt2Check", href: SONAR_DASHBOARD, external: true },
    { numKey: "receipt3Num", textKey: "receipt3Text", checkKey: "receipt3Check", href: SCORECARD, external: true },
    { numKey: "receipt4Num", textKey: "receipt4Text", checkKey: "receipt4Check", href: RELEASES, external: true },
  ];

  return (
    <section className="vk-sect" id="receipts">
      <div className="vk-container">
        <div className="vk-section-head vk-reveal">
          <span className="vk-label">{t("landing.receiptsKicker")}</span>
          <h2>{t("landing.receiptsTitle")}</h2>
          <p>{t("landing.receiptsIntro")}</p>
        </div>

        <div className="vk-receipts-grid" data-stagger>
          {receipts.map(({ numKey, textKey, checkKey, href, external }, index) => (
            <article className="vk-receipt vk-reveal" key={numKey}>
              <div className={`vk-receipt-num${index === 3 ? " vk-receipt-num--mono" : ""}`}>
                {t(`landing.${numKey}`)}
              </div>
              <p className="vk-receipt-desc">{t(`landing.${textKey}`)}</p>
              <a
                className="vk-receipt-verify"
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {t(`landing.${checkKey}`)} ↗
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}