import { getPublicSecurityEmail } from "@/lib/securityContact";
import { getSiteOrigin } from "@/lib/siteUrl";

export const dynamic = "force-static";

/**
 * RFC 9116 security.txt. The contact address on /security is Cloudflare
 * obfuscated, so text-only crawlers and AI extractors see a placeholder;
 * this file is the machine-readable equivalent, and it is what a security
 * researcher's tooling looks for first.
 */
export function GET() {
  const origin = getSiteOrigin();
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const contact = getPublicSecurityEmail() ?? "security@vaultkeepr.xyz";

  const body = [
    `Contact: mailto:${contact}`,
    `Expires: ${expires}`,
    "Preferred-Languages: en, fr",
    `Canonical: ${origin}/.well-known/security.txt`,
    `Policy: ${origin}/security`,
    ""
  ].join("\n");

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400"
    }
  });
}
