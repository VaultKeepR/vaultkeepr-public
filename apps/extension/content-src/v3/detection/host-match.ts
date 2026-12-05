/**
 * Host helpers for the iframe heuristics.
 *
 * Heuristics used to test a regular expression such as /stripe\.com/ against
 * the whole `src` URL. That also matched `notstripe.com` (and
 * `stripe.com.attacker.example`) and CodeQL flags it as
 * js/regex/missing-regexp-anchor. Parse the URL once and compare its hostname
 * against explicit domains instead: `hostMatches` accepts the domain itself
 * and its subdomains, on a label boundary.
 */

export interface ParsedFrameUrl {
  /** Parsed URL, or null when the value is not a parseable (absolute or relative) URL. */
  url: URL | null;
  /** Lower-case hostname without a trailing dot, or "" when unavailable. */
  host: string;
  /** Lower-case pathname, or "" when unavailable. */
  path: string;
  /** Lower-case protocol including the colon, or "" when unavailable. */
  protocol: string;
}

export function parseFrameUrl(raw: string | null | undefined, base?: string): ParsedFrameUrl {
  const value = (raw || "").trim();
  if (!value) return { url: null, host: "", path: "", protocol: "" };
  try {
    const url = new URL(value, base || "https://frame.invalid/");
    return {
      url,
      host: url.hostname.toLowerCase().replace(/\.$/, ""),
      path: url.pathname.toLowerCase(),
      protocol: url.protocol.toLowerCase()
    };
  } catch {
    return { url: null, host: "", path: "", protocol: "" };
  }
}

/** True when `host` is exactly `domain` or one of its subdomains. */
export function hostMatches(host: string, domain: string): boolean {
  const h = host.toLowerCase();
  const d = domain.toLowerCase();
  if (!h || !d) return false;
  return h === d || h.endsWith(`.${d}`);
}

export function hostMatchesAny(host: string, domains: readonly string[]): boolean {
  return domains.some((d) => hostMatches(host, d));
}

/** Only http(s) frames can be anchor candidates: data:, javascript:, vbscript:, about: … are rejected. */
export function isHttpFrame(parsed: ParsedFrameUrl): boolean {
  return parsed.protocol === "https:" || parsed.protocol === "http:";
}
