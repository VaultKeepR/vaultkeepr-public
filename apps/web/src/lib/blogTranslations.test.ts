import { describe, expect, it } from "vitest";
import {
  BLOG_TRANSLATION_PAIRS,
  blogSlugFromPath,
  resolveBlogTranslationTwin,
  resolveHreflangLanguages
} from "@/lib/blogTranslations";

const ORIGIN = "https://vaultkeepr.xyz";

// Slugs the phase-3/4 arbitrages retire (or defer). No hreflang may ever
// target them: a false alternance pointing at a future 301 is worse than no
// alternance at all (decision blog-dedup rev. 3, §5 phase 1).
const FORBIDDEN_SLUGS = [
  "gestionnaire-sans-email-2026",
  "gestionnaire-sans-email-ni-telephone",
  "no-email-password-manager-2026",
  "best-self-hosted-password-managers",
  "best-password-manager-without-email",
  // Retired by the 2026-12-27 article merges (301 table in blogRedirects.json).
  "zero-knowledge-password-manager",
  "zero-knowledge-architecture",
  "password-managers-that-don-t-require-an-account-your-2026-guide",
  "ipfs-for-password-security",
  "ipfs-pour-la-securite-des-mots-de-passe",
  "seed-phrase-storage-security",
  "shamir-secret-sharing-password-manager",
  "digital-inheritance-web3",
  // Declarable only after the EN side is extended past 364 words (§3 groupe C).
  "bitwarden-vs-vaultwarden-comparatif",
  "bitwarden-vs-vaultwarden",
  // Unpublished on 2026-12-15 (draft: true), to republish after PQ activation.
  "post-quantum-password-manager",
  "gestionnaire-mots-de-passe-post-quantique"
];

describe("BLOG_TRANSLATION_PAIRS", () => {
  it("declares exactly the confirmed pairs", () => {
    expect(BLOG_TRANSLATION_PAIRS.map((p) => [p.fr, p.en])).toEqual([
      ["argon2id-vs-bcrypt-vs-scrypt-comparatif", "argon2id-vs-bcrypt-vs-scrypt"],
      ["account-abstraction-passkeys-explique", "account-abstraction-passkeys"],
      [
        "comment-nous-evitons-les-attaques-de-phishing",
        "how-we-prevent-phishing-attacks"
      ],
      ["synchronisation-decentralisee-crdt-ipfs", "decentralized-sync-crdt-ipfs"],
      ["alternatives-keeper", "keeper-alternatives"],
      [
        "chiffrement-sans-mot-de-passe-prf",
        "passwordless-encryption-prf"
      ],
      ["chiffrement-zero-knowledge", "what-is-zero-knowledge-encryption"],
      ["erreurs-gestionnaire-mots-de-passe", "password-manager-mistakes"],
      [
        "gestionnaire-auto-heberge-raspberry-pi",
        "self-hosted-password-manager-raspberry-pi"
      ],
      [
        "guide-gestionnaire-passwordless",
        "passwordless-password-manager-guide"
      ],
      ["guide-migration-lastpass", "how-to-migrate-from-lastpass"],
      [
        "heritage-numerique-web3",
        "digital-inheritance-password-manager"
      ],
      ["pourquoi-vaultkeepr", "why-were-building-vaultkeepr"],
      ["sauvegarde-nfc-chiffree", "nfc-encrypted-backup"],
      [
        "stockage-decentralise-mots-de-passe",
        "decentralized-password-storage"
      ],
      [
        "stocker-phrase-de-recuperation-crypto",
        "how-to-store-crypto-seed-phrases-safely"
      ],
      [
        "supprimer-comptes-en-ligne-definitivement",
        "how-to-delete-online-accounts-permanently"
      ],
      ["vaultkeepr-face-a-1password", "vaultkeepr-vs-1password"],
      ["vaultkeepr-vs-bitwarden-comparatif", "vaultkeepr-vs-bitwarden"],
      ["xchacha20-poly1305-chiffrement", "xchacha20-poly1305-encryption"],
      [
        "outils-terminal-agent-mcp-vaultkeepr",
        "vaultkeepr-cli-agent-mcp"
      ]
    ]);
  });

  // A pair whose H2 sequence differs on one side is a false alternation:
  // the H2 order must be identical, one by one, on both sides.
  it("never declares a pair whose H2 counts diverge", () => {
    expect(
      BLOG_TRANSLATION_PAIRS.map((p) => p.fr)
    ).not.toContain("argon2id-explique");
    expect(
      BLOG_TRANSLATION_PAIRS.map((p) => p.fr)
    ).not.toContain("meilleur-gestionnaire-auto-heberge");
    expect(
      BLOG_TRANSLATION_PAIRS.map((p) => p.fr)
    ).not.toContain("bitwarden-vs-vaultwarden-comparatif");
    expect(
      BLOG_TRANSLATION_PAIRS.map((p) => p.fr)
    ).not.toContain("meilleur-gestionnaire-sans-email");
    expect(
      BLOG_TRANSLATION_PAIRS.map((p) => p.fr)
    ).not.toContain("shamir-secret-sharing-explique");
  });

  it("never contains a retired or deferred slug", () => {
    const slugs = new Set(BLOG_TRANSLATION_PAIRS.flatMap((p) => [p.fr, p.en]));
    for (const forbidden of FORBIDDEN_SLUGS) {
      expect(slugs.has(forbidden)).toBe(false);
    }
  });

  it("uses each slug at most once, never on both sides of a pair", () => {
    const slugs = BLOG_TRANSLATION_PAIRS.flatMap((p) => [p.fr, p.en]);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      expect(pair.fr).not.toBe(pair.en);
    }
  });
});

describe("blogSlugFromPath", () => {
  it("matches exact /blog/<slug> article paths only", () => {
    expect(blogSlugFromPath("/blog/argon2id-explique")).toBe("argon2id-explique");
    expect(blogSlugFromPath("/blog")).toBeNull();
    expect(blogSlugFromPath("/blog/")).toBeNull();
    expect(blogSlugFromPath("/fr/blog/argon2id-explique")).toBeNull();
    expect(blogSlugFromPath("/blog/argon2id-explique/opengraph-image")).toBeNull();
    expect(blogSlugFromPath("/blog/images/argon2id-cover.png")).toBeNull();
    expect(blogSlugFromPath("/blog/Argon2id-Explique")).toBeNull();
    expect(blogSlugFromPath("/blog/argon2id_explique")).toBeNull();
    expect(blogSlugFromPath("/password-manager")).toBeNull();
  });
});

describe("resolveHreflangLanguages", () => {
  type Post = { slug: string; lang: "en" | "fr" };
  const lookup = (posts: Post[]) => {
    const bySlug = new Map(posts.map((p) => [p.slug, p]));
    return (slug: string) => bySlug.get(slug) ?? null;
  };
  const fullStore = (): Post[] =>
    BLOG_TRANSLATION_PAIRS.flatMap((pair) => [
      { slug: pair.fr, lang: "fr" as const },
      { slug: pair.en, lang: "en" as const }
    ]);

  it("returns the same reciprocal cluster from either side of a pair", () => {
    for (const pair of BLOG_TRANSLATION_PAIRS) {
      const findPost = lookup(fullStore());
      const expected = {
        "x-default": `${ORIGIN}/blog/${pair.en}`,
        en: `${ORIGIN}/blog/${pair.en}`,
        fr: `${ORIGIN}/blog/${pair.fr}`
      };
      expect(resolveHreflangLanguages(pair.fr, findPost, ORIGIN)).toEqual(expected);
      expect(resolveHreflangLanguages(pair.en, findPost, ORIGIN)).toEqual(expected);
    }
  });

  it("normalizes a trailing slash on the origin", () => {
    const findPost = lookup(fullStore());
    const [pair] = BLOG_TRANSLATION_PAIRS;
    const languages = resolveHreflangLanguages(pair.fr, findPost, `${ORIGIN}/`);
    expect(languages?.fr).toBe(`${ORIGIN}/blog/${pair.fr}`);
    expect(languages?.en).toBe(`${ORIGIN}/blog/${pair.en}`);
    expect(languages?.["x-default"]).toBe(`${ORIGIN}/blog/${pair.en}`);
  });

  it("returns a self-referencing solo cluster for an unpaired slug", () => {
    const findPost = lookup([
      ...fullStore(),
      { slug: "meilleur-gestionnaire-sans-email", lang: "fr" }
    ]);
    const slug = "meilleur-gestionnaire-sans-email";
    expect(resolveHreflangLanguages(slug, findPost, ORIGIN)).toEqual({
      "x-default": `${ORIGIN}/blog/${slug}`,
      fr: `${ORIGIN}/blog/${slug}`
    });
  });

  it("declares no cluster on a deferred or retired slug", () => {
    const findPost = lookup([
      ...fullStore(),
      { slug: "bitwarden-vs-vaultwarden-comparatif", lang: "fr" },
      { slug: "bitwarden-vs-vaultwarden", lang: "en" }
    ]);
    for (const slug of ["bitwarden-vs-vaultwarden-comparatif", "bitwarden-vs-vaultwarden"]) {
      expect(resolveHreflangLanguages(slug, findPost, ORIGIN)).toBeNull();
    }
  });

  it("returns null only when the article itself is unknown", () => {
    const findPost = lookup(fullStore());
    expect(resolveHreflangLanguages("unknown-slug", findPost, ORIGIN)).toBeNull();
  });

  it("falls back to a solo cluster when the partner post is missing", () => {
    const [pair] = BLOG_TRANSLATION_PAIRS;
    const findPost = lookup([{ slug: pair.fr, lang: "fr" }]);
    expect(resolveHreflangLanguages(pair.fr, findPost, ORIGIN)).toEqual({
      "x-default": `${ORIGIN}/blog/${pair.fr}`,
      fr: `${ORIGIN}/blog/${pair.fr}`
    });
  });

  it("never advertises a twin whose frontmatter lang contradicts the registry", () => {
    const [pair] = BLOG_TRANSLATION_PAIRS;
    const findPost = lookup([
      { slug: pair.fr, lang: "en" },
      { slug: pair.en, lang: "en" }
    ]);
    const languages = resolveHreflangLanguages(pair.en, findPost, ORIGIN);
    expect(languages).toEqual({
      "x-default": `${ORIGIN}/blog/${pair.en}`,
      en: `${ORIGIN}/blog/${pair.en}`
    });
    expect(languages).not.toHaveProperty("fr");
  });
});

describe("resolveBlogTranslationTwin", () => {
  const pair = BLOG_TRANSLATION_PAIRS[0];
  const posts = new Map<string, { slug: string; lang: "en" | "fr" }>([
    [pair.fr, { slug: pair.fr, lang: "fr" }],
    [pair.en, { slug: pair.en, lang: "en" }],
    ["orphan-fr", { slug: "orphan-fr", lang: "fr" }]
  ]);
  const find = (slug: string) => posts.get(slug) ?? null;

  it("returns the other side of a confirmed pair in both directions", () => {
    expect(resolveBlogTranslationTwin(pair.fr, find)).toEqual({ slug: pair.en, lang: "en" });
    expect(resolveBlogTranslationTwin(pair.en, find)).toEqual({ slug: pair.fr, lang: "fr" });
  });

  it("refuses a twin whose frontmatter lang contradicts the registry", () => {
    const wrong = (slug: string) =>
      slug === pair.en ? { slug: pair.en, lang: "fr" as const } : find(slug);
    expect(resolveBlogTranslationTwin(pair.fr, wrong)).toBeNull();
  });

  it("returns null when the slug has no pair or the twin is missing", () => {
    expect(resolveBlogTranslationTwin("orphan-fr", find)).toBeNull();
    expect(resolveBlogTranslationTwin("how-to-export-1password-vault", find)).toBeNull();
  });
});
