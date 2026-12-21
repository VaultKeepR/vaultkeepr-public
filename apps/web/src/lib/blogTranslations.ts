import type { BlogPostMeta } from "@/lib/blogUtils";
import { isRetiredBlogSlug } from "@/lib/blogRedirects";

// Confirmed FR/EN blog translation pairs — the ONLY pairs hreflang may ever
// declare. A pair is added here one at a time, after checking the ORDER of the
// H2s (not just their count) on both sides; guessing is forbidden: a false
// alternance is worse than no alternance. Scope enforced by the decision
// 20261114-0245_DECISION_blog-dedup.md rev. 3 §5 phase 1 and the seo review
// comment on kanban t_c922f706 (both sides must survive the phase-3 301s).
export interface BlogTranslationPair {
  fr: string;
  en: string;
}

export const BLOG_TRANSLATION_PAIRS: readonly BlogTranslationPair[] = [
  {
    fr: "argon2id-vs-bcrypt-vs-scrypt-comparatif",
    en: "argon2id-vs-bcrypt-vs-scrypt"
  },
  { fr: "account-abstraction-passkeys-explique", en: "account-abstraction-passkeys" },
  {
    fr: "comment-nous-evitons-les-attaques-de-phishing",
    en: "how-we-prevent-phishing-attacks"
  },
  {
    fr: "synchronisation-decentralisee-crdt-ipfs",
    en: "decentralized-sync-crdt-ipfs"
  },
  // Pairs validated on 2026-11-30 by comparing the live H2 order of both
  // sides (SEO audit 2026-11-24 §5): every pair below has the same H2
  // sequence, one by one, on the FR and the EN article.
  { fr: "alternatives-keeper", en: "keeper-alternatives" },
  {
    fr: "chiffrement-sans-mot-de-passe-prf",
    en: "passwordless-encryption-prf"
  },
  { fr: "chiffrement-zero-knowledge", en: "what-is-zero-knowledge-encryption" },
  { fr: "erreurs-gestionnaire-mots-de-passe", en: "password-manager-mistakes" },
  {
    fr: "gestionnaire-auto-heberge-raspberry-pi",
    en: "self-hosted-password-manager-raspberry-pi"
  },
  {
    fr: "guide-gestionnaire-passwordless",
    en: "passwordless-password-manager-guide"
  },
  { fr: "guide-migration-lastpass", en: "how-to-migrate-from-lastpass" },
  { fr: "heritage-numerique-web3", en: "digital-inheritance-web3" },
  {
    fr: "ipfs-pour-la-securite-des-mots-de-passe",
    en: "ipfs-for-password-security"
  },
  { fr: "pourquoi-vaultkeepr", en: "why-were-building-vaultkeepr" },
  { fr: "sauvegarde-nfc-chiffree", en: "nfc-encrypted-backup" },
  {
    fr: "stockage-decentralise-mots-de-passe",
    en: "decentralized-password-storage"
  },
  {
    fr: "stocker-phrase-de-recuperation-crypto",
    en: "how-to-store-crypto-seed-phrases-safely"
  },
  {
    fr: "supprimer-comptes-en-ligne-definitivement",
    en: "how-to-delete-online-accounts-permanently"
  },
  { fr: "vaultkeepr-face-a-1password", en: "vaultkeepr-vs-1password" },
  { fr: "vaultkeepr-vs-bitwarden-comparatif", en: "vaultkeepr-vs-bitwarden" },
  { fr: "xchacha20-poly1305-chiffrement", en: "xchacha20-poly1305-encryption" },
  // H2 order compared on both rendered articles on 2026-12-14: the seven
  // headings answer each other one by one.
  {
    fr: "outils-terminal-agent-mcp-vaultkeepr",
    en: "vaultkeepr-cli-agent-mcp"
  }
];

// Same shape as isBlogSlug() in blogUtils, kept local so middleware (Edge
// runtime) can import this module without pulling node:fs in.
const BLOG_ARTICLE_PATH = /^\/blog\/([a-z0-9-]+)$/;

/** The article slug when pathname is exactly /blog/<slug>, else null. */
export function blogSlugFromPath(pathname: string): string | null {
  const match = BLOG_ARTICLE_PATH.exec(pathname);
  return match ? match[1] : null;
}

type LangPost = Pick<BlogPostMeta, "slug" | "lang">;

/**
 * Slugs whose hreflang alternates are deferred by the blog-dedup arbitration
 * (rev. 3, §5 phase 1): advertising a twin that will answer 301 is worse than
 * declaring none. They keep their URL in the sitemap but carry no cluster.
 */
export const DEFERRED_HREFLANG_SLUGS: ReadonlySet<string> = new Set([
  "bitwarden-vs-vaultwarden-comparatif",
  "bitwarden-vs-vaultwarden"
]);

/** True when `slug` answers 301 or carries no declarable hreflang pair. */
export function isHreflangDeferred(slug: string): boolean {
  return DEFERRED_HREFLANG_SLUGS.has(slug) || isRetiredBlogSlug(slug);
}

/**
 * hreflang cluster of one article, or null when the article itself is unknown.
 *
 * A pair declared in BLOG_TRANSLATION_PAIRS and confirmed on both sides gets
 * the reciprocal fr/en/x-default cluster. Every other article gets a solo
 * cluster (x-default + its own language) pointing at itself: the sitemap and
 * the page head must carry a cluster on 100% of article URLs, and no article
 * may ever advertise a French twin that does not answer 200 (SEO fixes
 * 2026-12-13, P1.2). `/fr/blog/<slug>` answers 308 to the EN path, so a
 * missing twin is never guessed.
 */
/**
 * The other-language twin of `slug` when both sides of the pair exist AND
 * their frontmatter lang matches the registry side, else null. Used by the
 * article language switch: no twin means "no translation", never a guess.
 */
export function resolveBlogTranslationTwin(
  slug: string,
  findPost: (slug: string) => LangPost | null
): { slug: string; lang: "en" | "fr" } | null {
  const pair = BLOG_TRANSLATION_PAIRS.find((p) => p.fr === slug || p.en === slug);
  if (!pair) return null;
  const twinSlug = pair.fr === slug ? pair.en : pair.fr;
  const expected = pair.fr === slug ? "en" : "fr";
  const twin = findPost(twinSlug);
  if (!twin || twin.lang !== expected) return null;
  return { slug: twin.slug, lang: twin.lang };
}

export function resolveHreflangLanguages(
  slug: string,
  findPost: (slug: string) => LangPost | null,
  origin: string
): Record<string, string> | null {
  const post = findPost(slug);
  if (!post) return null;
  if (isHreflangDeferred(slug)) return null;
  const base = origin.replace(/\/$/, "");
  const pair = BLOG_TRANSLATION_PAIRS.find((p) => p.fr === slug || p.en === slug);
  if (!pair) return soloCluster(base, post);
  const frPost = findPost(pair.fr);
  const enPost = findPost(pair.en);
  if (!frPost || !enPost) return soloCluster(base, post);
  if (frPost.lang !== "fr" || enPost.lang !== "en") return soloCluster(base, post);
  return {
    "x-default": `${base}/blog/${pair.en}`,
    en: `${base}/blog/${pair.en}`,
    fr: `${base}/blog/${pair.fr}`
  };
}

/** Self-referencing cluster for an article whose other-language twin is absent. */
function soloCluster(base: string, post: LangPost): Record<string, string> {
  const url = `${base}/blog/${post.slug}`;
  return { "x-default": url, [post.lang]: url };
}
