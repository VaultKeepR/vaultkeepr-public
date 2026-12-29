"use client";

import { useLocale } from "@/context/LocaleContext";
import type { Locale } from "@vaultkeepr/i18n";
import type { ScorecardSnapshot } from "@/lib/scorecard";

const CODEQL_RUNS =
  "https://github.com/VaultKeepR/vaultkeepr-public/actions/workflows/codeql.yml";
const CI_RUNS = "https://github.com/VaultKeepR/vaultkeepr-public/actions";
const SCORECARD = "https://scorecard.dev/viewer/?uri=github.com/VaultKeepR/vaultkeepr-public";
const SECURITY_POLICY =
  "https://github.com/VaultKeepR/vaultkeepr-public/blob/main/SECURITY.md";

function formatScore(locale: Locale, score: number): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(score);
}

function formatScanDate(locale: Locale, isoDate: string): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(isoDate));
}

interface Receipt {
  numKey?: string;
  textKey?: string;
  num?: string | null;
  text?: string | null;
  checkKey: string;
  href: string;
  external: boolean;
}

/**
 * "Receipts, not promises" (design spec §4.1): four glass cards, mono numerals,
 * each claim linking to the thing itself. The Scorecard score and scan date
 * are fetched server-side by the page (cached hourly, link only on failure);
 * the test count is re-measured on public main at each release.
 */
interface ReceiptsSectionProps {
  scorecard?: ScorecardSnapshot | null;
}

export function ReceiptsSection({ scorecard = null }: ReceiptsSectionProps) {
  const { locale, t } = useLocale();

  const receipts: Receipt[] = [
    { numKey: "receipt1Num", textKey: "receipt1Text", checkKey: "receipt1Check", href: CI_RUNS, external: true },
    { numKey: "receipt2Num", textKey: "receipt2Text", checkKey: "receipt2Check", href: CODEQL_RUNS, external: true },
    scorecard
      ? {
          num: t("landing.receipt3Num", { score: formatScore(locale, scorecard.score) }),
          text: t("landing.receipt3Text", { date: formatScanDate(locale, scorecard.date) }),
          checkKey: "receipt3Check",
          href: SCORECARD,
          external: true,
        }
      : { num: null, text: null, checkKey: "receipt3Check", href: SCORECARD, external: true },
    { numKey: "receipt4Num", textKey: "receipt4Text", checkKey: "receipt4Check", href: SECURITY_POLICY, external: true },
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
          {receipts.map(({ numKey, textKey, num, text, checkKey, href, external }, index) => {
            const displayNum = num !== undefined ? num : numKey ? t(`landing.${numKey}`) : null;
            const displayText = text !== undefined ? text : textKey ? t(`landing.${textKey}`) : null;
            return (
              <article className="vk-receipt vk-reveal" key={numKey ?? checkKey}>
                {displayNum && (
                  <div className={`vk-receipt-num${index === 3 ? " vk-receipt-num--mono" : ""}`}>
                    {displayNum}
                  </div>
                )}
                {displayText && <p className="vk-receipt-desc">{displayText}</p>}
                <a
                  className="vk-receipt-verify"
                  href={href}
                  {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {t(`landing.${checkKey}`)} ↗
                </a>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
