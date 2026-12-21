import { marked } from "marked";

// Content lives in git (apps/web/content/blog) and the managed store, both
// reviewed before publication. This sanitizer is a second line of defense,
// not a full HTML sanitizer: upgrade to isomorphic-dompurify if untrusted
// authors ever write posts.

// Wrapping tables keeps wide comparison grids scrolling inside their own box
// instead of pushing the whole page sideways on mobile. The markup comes from
// this constant, never from the post body, so no new tag or attribute becomes
// acceptable in author content.
const TABLE_WRAP_LABELS: Record<"en" | "fr", string> = {
  en: "Data table",
  fr: "Tableau de données"
};

export function renderBlogMarkdown(markdown: string, lang: "en" | "fr" = "en"): string {
  const html = marked.parse(markdown, { async: false }) as string;
  return html
    // The page template already renders the article <h1>. A `# Title` line at
    // the top of the body (or any body-level H1) would compete with it, so the
    // first body H1 is dropped once, here, instead of editing every article.
    .replace(/<h1[^>]*>[\s\S]*?<\/h1>\s*/i, "")
    .replace(
      /<table>[\s\S]*?<\/table>/gi,
      (table) =>
        `<div class="vk-table-wrap" role="region" aria-label="${TABLE_WRAP_LABELS[lang]}" tabindex="0">${table}</div>`
    )
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<(iframe|object|embed|form)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(iframe|object|embed|form)[^>]*\/?>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}
