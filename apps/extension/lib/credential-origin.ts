import { getDomain } from "tldts";
import { isExactHostMatchEnabled } from "./exact-host-setting";

export interface CredentialOriginMatchOptions {
  /**
   * When true, only the exact hostname matches (a leading `www.` is ignored
   * on both sides). Default false keeps the eTLD+1 policy. When omitted, the
   * opt-in extension setting is used.
   */
  exactHost?: boolean;
}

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

function normalisedHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

/** Use one policy for suggestions and both sides of the iframe fill relay. */
export function matchesCredentialOrigin(
  entry: string | null | undefined,
  page: string | null | undefined,
  options: CredentialOriginMatchOptions = {}
): boolean {
  const a = parseCredentialUrl(entry);
  const b = parseCredentialUrl(page);
  if (!a || !b) return false;
  const hostA = normalisedHost(a);
  const hostB = normalisedHost(b);
  if (options.exactHost ?? isExactHostMatchEnabled()) {
    return hostA === hostB;
  }
  const site = (host: string) => getDomain(host, { allowPrivateDomains: true }) || host;
  return site(hostA) === site(hostB);
}
