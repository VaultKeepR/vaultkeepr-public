/**
 * Domain allowlist for the HTTP broker (`vaultkeepr-agent-http`).
 *
 * Pure and side-effect free: it only decides whether a URL is inside the
 * domains a mandate allows. It never reads an entry value and never touches
 * the environment, so it is safe to unit-test in isolation.
 */

interface ParsedPrefix {
  origin: string;
  pathname: string;
}

function parsePrefix(prefix: string): ParsedPrefix | null {
  let url: URL;
  try {
    url = new URL(prefix.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return { origin: url.origin, pathname: url.pathname };
}

/**
 * `true` when the URL's origin equals a prefix origin and its path starts with
 * that prefix's path (or the prefix carries no path). A malformed prefix never
 * matches; when no prefix matches, the answer is `false` (fail closed).
 */
export function urlMatchesAllowedPrefixes(
  rawUrl: string,
  prefixes: readonly string[]
): boolean {
  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return false;
  }

  for (const prefix of prefixes) {
    const parsed = parsePrefix(prefix);
    if (parsed === null) continue; // a bad entry never widens the list
    if (parsed.origin !== target.origin) continue;
    if (parsed.pathname === "" || parsed.pathname === "/") return true;
    if (target.pathname === parsed.pathname) return true;
    const boundary = parsed.pathname.endsWith("/")
      ? parsed.pathname
      : `${parsed.pathname}/`;
    if (target.pathname.startsWith(boundary)) return true;
  }

  return false;
}
