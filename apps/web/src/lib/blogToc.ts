/**
 * Blog posts are Markdown rendered by marked, which emits bare <h2>/<h3> with
 * no anchors. The redesign's sticky TOC (and deep links to a section) need ids,
 * so this server-side pass adds them before the HTML is injected.
 *
 * Additive only: existing ids are left untouched, the heading text is not
 * modified, and the slug matches the convention used by the legal pages
 * ("At a glance" -> "at-a-glance"). Duplicate slugs get a numeric suffix.
 */
function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function headingText(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

export function addHeadingIds(html: string): string {
  const used = new Set<string>();
  return html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (match, level: string, inner: string) => {
    const base = slugify(headingText(inner)) || `section-${used.size + 1}`;
    let id = base;
    let n = 2;
    while (used.has(id)) {
      id = `${base}-${n}`;
      n += 1;
    }
    used.add(id);
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });
}