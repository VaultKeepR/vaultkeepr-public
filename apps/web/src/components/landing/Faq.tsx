import type { ReactNode } from "react";

export interface FaqItem {
  question: string;
  answer: ReactNode;
}

/** Stable anchor id from a question: "Can I recover my vault?" -> "can-i-recover-my-vault". */
export function faqId(question: string): string {
  return question
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/**
 * The one FAQ rendering used across the site. Native <details> (zero JS), glass
 * card per question (design spec §2.8): the coral +/- marker comes from the CSS
 * kit, so no extra glyph is rendered here.
 * Each question keeps its id, so deep links (#question) land on it, and an open
 * answer shows a direct link to itself.
 */
export function Faq({ items, linkLabel = "Direct link to this question" }: {
  items: FaqItem[];
  linkLabel?: string;
}) {
  return (
    <div className="vk-faq">
      {items.map((item) => {
        const anchor = faqId(item.question);
        return (
          <details key={anchor} id={anchor} className="scroll-mt-24">
            <summary>
              <span>{item.question}</span>
            </summary>
            <div className="vk-faq-a">
              {item.answer}
              <p className="mt-4 text-xs">
                <a href={`#${anchor}`} className="vk-link">
                  {linkLabel}
                </a>
              </p>
            </div>
          </details>
        );
      })}
    </div>
  );
}