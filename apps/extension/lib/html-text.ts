/**
 * Markup stripping for the text-extraction fallbacks (offscreen document and
 * background worker).
 *
 * A regex cascade cannot strip HTML safely: CodeQL reports
 * js/incomplete-multi-character-sanitization and js/bad-tag-filter on the
 * `<[^>]+>` / `</script >` patterns, and a crafted page (`<scr<script>ipt>`,
 * unclosed comment, quoted attribute containing `>`) slips through. This is a
 * small scanner instead: it skips a start tag together with its quoted
 * attributes, drops the raw-text element body (script, style) as a unit, and
 * never rewrites text it did not identify as markup.
 */

const DROPPED_ELEMENTS = new Set([
  "script",
  "style",
  "nav",
  "header",
  "footer",
  "noscript",
  "template",
  "svg",
  "iframe"]);

/** Index just past the `>` that closes the tag starting at `start`, or -1. */
function endOfTag(html: string, start: number): number {
  let quote: string | null = null;
  for (let i = start + 1; i < html.length; i++) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "\"" || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ">") return i + 1;
  }
  return -1;
}

/** Tag name of the tag starting at `start` (lowercased), "" when malformed. */
function tagName(html: string, start: number, end: number): string {
  let i = start + 1;
  if (html[i] === "/") i++;
  let name = "";
  while (i < end) {
    const ch = html[i];
    if (ch === ">" || ch === "/" || ch === " " || ch === "\t" || ch === "\n" || ch === "\r") break;
    name += ch;
    i++;
  }
  return name.toLowerCase();
}

function findElementEnd(html: string, name: string, from: number): number {
  const lower = html.toLowerCase();
  const close = `</${name}`;
  const index = lower.indexOf(close, from);
  if (index === -1) return html.length;
  const closeEnd = endOfTag(html, index);
  return closeEnd === -1 ? html.length : closeEnd;
}

/**
 * Returns the visible text of `html`: tags removed, dropped elements (script,
 * style, nav, header, footer, …) removed with their content, entities left
 * as-is, whitespace collapsed.
 */
export function stripMarkup(html: string): string {
  if (!html) return "";
  let out = "";
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    const next = html[lt + 1] ?? "";
    if (!/[A-Za-z/!?]/.test(next)) {
      // "<" not followed by a tag name is text ("2 < 3", "a< b").
      out += "<";
      i = lt + 1;
      continue;
    }
    const tagEnd = endOfTag(html, lt);
    if (tagEnd === -1) {
      out += html.slice(lt);
      break;
    }
    const name = tagName(html, lt, tagEnd);
    const isClosing = html[lt + 1] === "/";
    const selfClosing = html[tagEnd - 2] === "/";
    if (DROPPED_ELEMENTS.has(name) && !isClosing && !selfClosing) {
      out += " ";
      // Content of a dropped element goes away with it (nested elements of the
      // same name are rare on a page and only cost a little extra text).
      i = findElementEnd(html, name, tagEnd);
      continue;
    }
    // Tags separate words: keep a space so "a<b>b</b>c" does not become "abc".
    out += " ";
    i = tagEnd;
  }
  return out.replace(/\s+/g, " ").trim();
}
