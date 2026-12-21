/**
 * Small, linear HTML helpers used for reviewed blog content.
 *
 * The previous implementation chained regex replacements on rendered HTML,
 * which CodeQL flags as incomplete multi-character sanitization. This parser
 * scans tags and entities explicitly and rebuilds only allowlisted markup.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " "
};

export function decodeHtmlEntities(value: string): string {
  let out = "";
  let i = 0;
  while (i < value.length) {
    const amp = value.indexOf("&", i);
    if (amp === -1) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, amp);
    const semi = value.indexOf(";", amp + 1);
    if (semi === -1 || semi - amp > 10) {
      out += "&";
      i = amp + 1;
      continue;
    }
    const body = value.slice(amp + 1, semi);
    let decoded: string | null = null;
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const code = Number.parseInt(body.slice(2), 16);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) decoded = String.fromCodePoint(code);
    } else if (body.startsWith("#")) {
      const code = Number.parseInt(body.slice(1), 10);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) decoded = String.fromCodePoint(code);
    } else if (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, body)) {
      decoded = NAMED_ENTITIES[body];
    }
    if (decoded === null) {
      out += value.slice(amp, semi + 1);
    } else {
      out += decoded;
    }
    i = semi + 1;
  }
  return out;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Removes tags and comments while keeping text content. */
export function stripHtmlTags(html: string): string {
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
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    let j = lt + 1;
    let quote = "";
    while (j < html.length) {
      const ch = html[j];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j += 1;
    }
    if (j >= html.length) {
      out += html.slice(lt);
      break;
    }
    i = j + 1;
  }
  return out;
}

const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "form", "svg", "math", "template", "noscript"]);
const VOID_TAGS = new Set(["br", "hr", "img"]);
const ALLOWED_TAGS = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "a", "strong", "em", "b", "i", "u", "s", "del", "ins",
  "code", "pre", "blockquote", "ul", "ol", "li", "hr", "br", "table", "thead", "tbody", "tfoot",
  "tr", "th", "td", "img", "sup", "sub", "dl", "dt", "dd", "figure", "figcaption", "span", "div"
]);
const GLOBAL_ATTRS = new Set(["class", "id", "title", "role", "tabindex", "aria-hidden", "aria-label"]);
const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "rel", "target"]),
  img: new Set(["src", "alt", "width", "height", "loading", "decoding"]),
  td: new Set(["colspan", "rowspan", "align"]),
  th: new Set(["colspan", "rowspan", "align", "scope"]),
  ol: new Set(["start"]),
  code: new Set(["class"])
};

function isSpace(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";
}

function isNameChar(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (
    (c >= 48 && c <= 57) ||
    (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    ch === "-" ||
    ch === "_" ||
    ch === ":"
  );
}

function isSafeUrl(rawValue: string): boolean {
  let value = decodeHtmlEntities(rawValue).trim();
  let cleaned = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) cleaned += value[i];
  }
  value = cleaned.toLowerCase();
  if (value.startsWith("/") || value.startsWith("#") || value.startsWith("./") || value.startsWith("../")) {
    return true;
  }
  const colon = value.indexOf(":");
  if (colon === -1) return true;
  const slash = value.indexOf("/");
  const query = value.indexOf("?");
  const hash = value.indexOf("#");
  if (slash !== -1 && slash < colon) return true;
  if (query !== -1 && query < colon) return true;
  if (hash !== -1 && hash < colon) return true;
  const scheme = value.slice(0, colon);
  return scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel";
}

interface ParsedAttribute {
  name: string;
  value: string;
}

function parseAttributes(raw: string): ParsedAttribute[] {
  const attrs: ParsedAttribute[] = [];
  let i = 0;
  while (i < raw.length) {
    while (i < raw.length && (isSpace(raw[i]) || raw[i] === "/")) i += 1;
    if (i >= raw.length) break;
    const nameStart = i;
    while (i < raw.length && isNameChar(raw[i])) i += 1;
    if (i === nameStart) {
      i += 1;
      continue;
    }
    const name = raw.slice(nameStart, i).toLowerCase();
    while (i < raw.length && isSpace(raw[i])) i += 1;
    let value = "";
    if (raw[i] === "=") {
      i += 1;
      while (i < raw.length && isSpace(raw[i])) i += 1;
      const ch = raw[i];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i += 1;
        const valueStart = i;
        while (i < raw.length && raw[i] !== quote) i += 1;
        value = raw.slice(valueStart, i);
        if (i < raw.length) i += 1;
      } else {
        const valueStart = i;
        while (i < raw.length && !isSpace(raw[i])) i += 1;
        value = raw.slice(valueStart, i);
      }
    }
    attrs.push({ name, value });
  }
  return attrs;
}

function findClosingTagEnd(html: string, from: number, tagName: string): number {
  const lower = html.toLowerCase();
  const needle = `</${tagName}`;
  let search = from;
  while (search < lower.length) {
    const idx = lower.indexOf(needle, search);
    if (idx === -1) return html.length;
    const after = idx + needle.length;
    const next = lower[after];
    if (next === undefined || isSpace(next) || next === ">" || next === "/") {
      const gt = html.indexOf(">", after);
      if (gt !== -1) return gt + 1;
    }
    search = idx + needle.length;
  }
  return html.length;
}

/** Rebuilds HTML from a conservative allowlist; unknown tags are dropped, dangerous ones with their content. */
export function sanitizeBlogHtml(html: string): string {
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
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      const end = html.indexOf(">", lt + 2);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    let j = lt + 1;
    let quote = "";
    while (j < html.length) {
      const ch = html[j];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j += 1;
    }
    if (j >= html.length) {
      out += "&lt;" + html.slice(lt + 1);
      break;
    }
    let k = lt + 1;
    while (k < j && isSpace(html[k])) k += 1;
    let closing = false;
    if (html[k] === "/") {
      closing = true;
      k += 1;
    }
    const nameStart = k;
    while (k < j && isNameChar(html[k])) k += 1;
    const name = html.slice(nameStart, k).toLowerCase();
    i = j + 1;
    if (!name) continue;

    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing) {
        const rest = html.slice(k, j).trim();
        if (!rest.endsWith("/")) i = findClosingTagEnd(html, i, name);
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;
    if (closing) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`;
      continue;
    }

    const attrs = parseAttributes(html.slice(k, j));
    const allowedForTag = TAG_ATTRS[name];
    let outTag = `<${name}`;
    for (const attr of attrs) {
      if (!GLOBAL_ATTRS.has(attr.name) && !(allowedForTag && allowedForTag.has(attr.name))) continue;
      if (attr.name === "href" || attr.name === "src") {
        if (!isSafeUrl(attr.value)) continue;
      }
      outTag += ` ${attr.name}="${escapeHtml(decodeHtmlEntities(attr.value))}"`;
    }
    outTag += ">";
    out += outTag;
  }
  return out;
}
