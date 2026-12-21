import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BLOG_TRANSLATION_PAIRS } from "@/lib/blogTranslations";

const webRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../../..");
const require = createRequire(import.meta.url);

const RETIRED = [
  {
    source: "/blog/wallet-authentication-explained",
    destination: "/blog/passwordless-password-manager-guide"
  },
  {
    source: "/fr/blog/wallet-authentication-explained",
    destination: "/blog/passwordless-password-manager-guide"
  },
  {
    source: "/blog/authentification-wallet-expliquee",
    destination: "/blog/guide-gestionnaire-passwordless"
  },
  {
    source: "/fr/blog/authentification-wallet-expliquee",
    destination: "/blog/guide-gestionnaire-passwordless"
  }
];

describe("wallet-authentication blog removal", () => {
  it("redirects both retired slugs and their /fr prefix permanently, exactly", async () => {
    const nextConfig = require(join(webRoot, "next.config.js"));
    const redirects = await nextConfig.redirects();

    for (const expected of RETIRED) {
      const matches = redirects.filter(
        (rule: { source: string }) => rule.source === expected.source
      );
      expect(matches).toHaveLength(1);
      expect(matches[0].destination).toBe(expected.destination);
      expect(matches[0].permanent).toBe(true);
      expect(matches[0].statusCode).toBeUndefined();
    }
  });

  it("keeps no translation pair, related link or article pointing at the retired slugs", () => {
    const slugs = [
      "wallet-authentication-explained",
      "authentification-wallet-expliquee"
    ];

    for (const pair of BLOG_TRANSLATION_PAIRS) {
      expect(slugs).not.toContain(pair.en);
      expect(slugs).not.toContain(pair.fr);
    }

    const blogDir = join(webRoot, "content", "blog");
    for (const slug of slugs) {
      expect(existsSync(join(blogDir, `${slug}.mdx`))).toBe(false);
    }
    for (const file of readdirSync(blogDir).filter((name) => name.endsWith(".mdx"))) {
      const body = readFileSync(join(blogDir, file), "utf-8");
      for (const slug of slugs) {
        expect(body, `${file} still links to ${slug}`).not.toContain(slug);
      }
    }

    const relatedLinks = readFileSync(
      join(webRoot, "src", "lib", "blogRelatedLinks.ts"),
      "utf-8"
    );
    for (const slug of slugs) {
      expect(relatedLinks).not.toContain(slug);
    }
  });
});
