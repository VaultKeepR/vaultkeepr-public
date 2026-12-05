import { getDomain } from "tldts";

/** A stored website may be a URL or a bare host, never an executable scheme. */
export function parseCredentialUrl(raw: string | null | undefined): URL | null {
  if (!raw || typeof raw !== "string") return null;
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(raw) && !/^[^/?#:\s]+:\d+(?:[/?#]|$)/.test(raw);
  try {
    const url = new URL(hasScheme ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

/** Use one policy for suggestions and both sides of the iframe fill relay. */
export function matchesCredentialOrigin(entry: string | null | undefined, page: string | null | undefined): boolean {
  const a = parseCredentialUrl(entry);
  const b = parseCredentialUrl(page);
  if (!a || !b) return false;
  const site = (url: URL) => {
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return getDomain(host, { allowPrivateDomains: true }) || host;
  };
  return site(a) === site(b);
}
