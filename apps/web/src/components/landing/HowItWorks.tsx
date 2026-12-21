"use client";

import { useLocale } from "@/context/LocaleContext";

/**
 * Four steps (design spec §4.1): mono step number with a hairline, title, one
 * paragraph. The icons of the previous design are gone — the mockup numbers the
 * steps instead, and the copy is unchanged.
 */
export function HowItWorks() {
  const { t } = useLocale();
  const steps = [
    { num: "01", titleKey: "landing.step1Title", descKey: "landing.step1Desc" },
    { num: "02", titleKey: "landing.step2Title", descKey: "landing.step2Desc" },
    { num: "03", titleKey: "landing.step3Title", descKey: "landing.step3Desc" },
    { num: "04", titleKey: "landing.step4Title", descKey: "landing.step4Desc" },
  ];

  return (
    <section className="vk-sect" id="how-it-works">
      <div className="vk-container">
        <div className="vk-section-head vk-reveal">
          <span className="vk-label">{t("landing.howTitle")}</span>
          <h2>{t("landing.howSubtitle")}</h2>
        </div>

        <div className="vk-steps-grid" data-stagger>
          {steps.map(({ num, titleKey, descKey }) => (
            <article className="vk-step vk-reveal" key={num}>
              <div className="vk-step-num">{num}</div>
              <h3>{t(titleKey)}</h3>
              <p>{t(descKey)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}