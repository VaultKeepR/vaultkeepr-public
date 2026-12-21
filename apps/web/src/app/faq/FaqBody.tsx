import type { Translations } from "@vaultkeepr/i18n";
import { headers } from "next/headers";
import { Faq } from "@/components/landing/Faq";

interface FaqBodyProps {
  dict: Translations;
  linkLabel?: string;
}

/**
 * Server-rendered FAQ: native <details> accordions (zero JS), FAQPage
 * JSON-LD preserved from the old home accordion section. Content comes
 * straight from the i18n dictionaries so EN and FR stay in parity.
 */
export async function FaqBody({ dict, linkLabel = "Direct link to this question" }: FaqBodyProps) {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const landing = dict.landing;

  const faqItems = [
    { question: landing.faqQ1, answer: landing.faqA1 },
    { question: landing.faqQ2, answer: landing.faqA2 },
    { question: landing.faqQ3, answer: landing.faqA3 },
    { question: landing.faqQ4, answer: landing.faqA4 },
    { question: landing.faqQ5, answer: landing.faqA5 }];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer }
    }))
  };

  return (
    <section className="py-16 sm:py-24">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mb-14">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight" style={{ color: "var(--vk-text)" }}>
            {landing.faqTitle}
          </h1>
          <p className="mt-4 text-base" style={{ color: "var(--vk-text-muted)" }}>
            {landing.faqSubtitle}
          </p>
        </div>

                <Faq items={faqItems} linkLabel={linkLabel} />
      </div>
    </section>);
}
