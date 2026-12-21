"use client";

import { useLocale } from "@/context/LocaleContext";

/**
 * First-person strip explaining the local-first SLM decision (design spec
 * §4.1): a single glass blockquote, 860px wide. The quote is lived experience
 * (not marketing copy): the AI features used to call an external API, they now
 * run on-device.
 */
export function FounderSection() {
  const { t } = useLocale();

  return (
    <section className="vk-quote" id="local-first">
      <div className="vk-container">
        <div className="vk-quote-inner vk-reveal">
          <span className="vk-label">{t("landing.founderKicker")}</span>
          <blockquote>
            <p>&ldquo;{t("landing.founderQuote")}&rdquo;</p>
            <cite>
              —{" "}
              <b>
                <a
                  href="https://x.com/0xJust1"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "inherit" }}
                >
                  Justin (@0xJust1)
                </a>
              </b>
              , {t("landing.founderAttrib")}
            </cite>
          </blockquote>
        </div>
      </div>
    </section>
  );
}