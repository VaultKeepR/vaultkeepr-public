"use client";

import { useEffect, useState } from "react";

type TocItem = { id: string; text: string; level: 2 | 3 };

/**
 * Sticky "On this page" column (design spec §2.7).
 *
 * Built from the real headings of the rendered content: h2 always, h3 only
 * when numbered ("5.1 Plans and pricing"), which is how the legal pages and the
 * posts are written. Reading the DOM keeps one implementation for the blog post
 * (HTML rendered from Markdown) and the legal pages (JSX), with no duplicated
 * table of contents to drift from the copy.
 */
export function Toc({
  rootSelector,
  label = "On this page",
}: {
  rootSelector: string;
  label?: string;
}) {
  const [items, setItems] = useState<TocItem[]>([]);

  useEffect(() => {
    const root = document.querySelector(rootSelector);
    if (!root) return;
    const next: TocItem[] = [];
    const used = new Set<string>();
    root.querySelectorAll<HTMLElement>("h2, h3").forEach((el) => {
      const text = (el.textContent ?? "").trim();
      if (!text) return;
      const level = el.tagName === "H2" ? 2 : 3;
      if (level === 3 && !/^\d/.test(text)) return;
      // Headings of the legal pages predate the TOC: assign a stable slug once,
      // in the DOM, instead of rewriting 34 headings by hand. Existing ids
      // (#acceptance, …) are never touched.
      if (!el.id) {
        const base =
          text
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 80) || `section-${used.size + 1}`;
        let id = base;
        let n = 2;
        while (used.has(id) || root.querySelector(`#${CSS.escape(id)}`)) {
          id = `${base}-${n}`;
          n += 1;
        }
        el.id = id;
      }
      used.add(el.id);
      next.push({ id: el.id, text, level });
    });
    setItems(next);
  }, [rootSelector]);

  return (
    <aside className="vk-toc" aria-label={label}>
      <span className="vk-toc-label">{label}</span>
      <nav>
        <ul>
          {items.map((item) => (
            <li key={item.id} data-level={item.level}>
              <a
                href={`#${item.id}`}
                className={item.level === 3 ? "vk-toc-sub" : undefined}
              >
                {item.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}