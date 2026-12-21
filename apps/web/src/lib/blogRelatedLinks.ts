// Contextual internal links injected after an article body, for posts whose
// .mdx lives outside this repository (managed store) and therefore cannot be
// edited here. Only slugs that genuinely need a forward link belong in this
// map: the article body stays the source of truth for everything else.
export interface BlogRelatedLink {
  /** Site-internal path, always an absolute path that answers 200. */
  href: string;
  /** Anchor text, written as the landing page would want to be cited. */
  label: string;
}

export const BLOG_RELATED_LINKS: Readonly<Record<string, readonly BlogRelatedLink[]>> = {
  // The 1Password export guide is the natural entry point of the migration
  // funnel: it already links the guide once in its body, this block adds the
  // second contextual link with the anchor the /migrate/1password page targets
  // (SEO fixes 2026-12-13, P2.2).
  "how-to-export-1password-vault": [
    { href: "/migrate/1password", label: "export your 1Password vault to VaultKeepR" }
  ]
};

export function getBlogRelatedLinks(slug: string): readonly BlogRelatedLink[] {
  return BLOG_RELATED_LINKS[slug] ?? [];
}
