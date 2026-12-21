import { getSiteOrigin } from "@/lib/siteUrl";

// /robots.txt is served by a route handler instead of app/robots.ts so the
// Content-Signal directive (a robots.txt-level signal, not a header) can be
// emitted next to the rules. Keep this list in sync with the Disallow set
// applied to the wildcard group and to every named AI group: a named group
// that only says "Allow: /" overrides the wildcard Disallow rules under
// RFC 9309, which exposed /api/, /fact-sheet and /redeem to those tokens.
const DISALLOW = ["/api/", "/fact-sheet", "/fact-sheet/", "/redeem", "/fr/redeem"];

const AI_AGENTS = ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"];

export const dynamic = "force-static";

export function GET() {
  const base = getSiteOrigin();
  const lines: string[] = ["# Content-Signal is declared here and in the response header", "Content-Signal: search=yes,ai-train=yes,ai-input=yes,use=reference", ""];

  lines.push("User-Agent: *", "Allow: /", ...DISALLOW.map((path) => `Disallow: ${path}`), "");

  for (const agent of AI_AGENTS) {
    lines.push(`User-Agent: ${agent}`);
  }
  lines.push("Allow: /", ...DISALLOW.map((path) => `Disallow: ${path}`), "");

  lines.push(`Sitemap: ${base}/new-sitemap.xml`, "");

  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" }
  });
}
