import { marked } from "marked";
import { sanitizeBlogHtml } from "@/lib/htmlSanitize";

// Content lives in git (apps/web/content/blog) and the managed store, both
// reviewed before publication. The allowlist sanitizer is a second line of
// defense, not a full HTML sanitizer: upgrade to isomorphic-dompurify if
// untrusted authors ever write posts.

// Wrapping tables keeps wide comparison grids scrolling inside their own box
// instead of pushing the whole page sideways on mobile. The markup comes from
// this constant, never from the post body, so no new tag or attribute becomes
// acceptable in author content.
const TABLE_WRAP_LABELS: Record<"en" | "fr", string> = {
  en: "Data table",
  fr: "Tableau de données"
};

export function renderBlogMarkdown(markdown: string, lang: "en" | "fr" = "en"): string {
  const rawHtml = marked.parse(markdown, { async: false }) as string;
  const safeHtml = sanitizeBlogHtml(rawHtml);
  return safeHtml
    // The page template already renders the article <h1>. A `# Title` line at
    // the top of the body (or any body-level H1) would compete with it, so the
    // first body H1 is dropped once, here, instead of editing every article.
    .replace(/<h1[^>]*>[\s\S]*?<\/h1>\s*/i, "")
    .replace(
      /<table>[\s\S]*?<\/table>/gi,
      (table) =>
        `<div class="vk-table-wrap" role="region" aria-label="${TABLE_WRAP_LABELS[lang]}" tabindex="0">${table}</div>`
    );
}
