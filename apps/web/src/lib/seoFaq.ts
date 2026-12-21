// FAQPage structured data built from the exact copy a page renders.
//
// The rendered FAQ and the JSON-LD must be textually identical (same
// questions, same answers, same order): both are generated from the one array
// the page already holds, so no drift is possible (SEO fixes 2026-12-13, P1.1).
export interface FaqEntry {
  question: string;
  answer: string;
}

export interface FaqPageJsonLdOptions {
  /** Absolute canonical URL of the page that carries the FAQ. */
  url?: string;
  /** BCP 47 language tag, e.g. "en-US" or "fr-FR". */
  inLanguage?: string;
}

export function buildFaqPageJsonLd(
  items: readonly FaqEntry[],
  options: FaqPageJsonLdOptions = {}
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(options.url ? { "@id": `${options.url}#faq`, url: options.url } : {}),
    ...(options.inLanguage ? { inLanguage: options.inLanguage } : {}),
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer }
    }))
  };
}
