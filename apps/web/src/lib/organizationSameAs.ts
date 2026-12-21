import {
  VAULT_KEEPER_ALTERNATIVETO_URL,
  VAULT_KEEPER_APP_STORE_URL,
  VAULT_KEEPER_CHROME_STORE_URL,
  VAULT_KEEPER_DEVTO_URL,
  VAULT_KEEPER_GITHUB_ORG_URL,
  VAULT_KEEPER_GITHUB_URL,
  VAULT_KEEPER_LINKEDIN_URL,
  VAULT_KEEPER_MASTODON_URL,
  VAULT_KEEPER_WIKIDATA_URL,
  VAULT_KEEPER_X_URL
} from "@/lib/socialUrls";

/**
 * The entity profile links declared in the Organization `sameAs` block.
 *
 * They are also rendered as real anchors by `OrganizationLinks` in the site
 * footer, so the structured data stays a strict mirror of the DOM: a URL that
 * is not a visible link on the page is never advertised here, and a link added
 * to the footer becomes declarable by adding it to this list only.
 *
 * Kept in this order for readability: identity, code, community, stores.
 * No Firefox AMO entry: the add-on listing answers 404 (removed by Mozilla on
 * 2026 review), so linking it would advertise a dead profile.
 */
export const ORGANIZATION_LINKS: ReadonlyArray<{ label: string; href: string; }> = [
  { label: "X (Twitter)", href: VAULT_KEEPER_X_URL },
  { label: "GitHub", href: VAULT_KEEPER_GITHUB_ORG_URL },
  { label: "vaultkeepr-public", href: VAULT_KEEPER_GITHUB_URL },
  { label: "LinkedIn", href: VAULT_KEEPER_LINKEDIN_URL },
  { label: "Dev.to", href: VAULT_KEEPER_DEVTO_URL },
  { label: "AlternativeTo", href: VAULT_KEEPER_ALTERNATIVETO_URL },
  { label: "Wikidata", href: VAULT_KEEPER_WIKIDATA_URL },
  { label: "Mastodon", href: VAULT_KEEPER_MASTODON_URL },
  { label: "Chrome Web Store", href: VAULT_KEEPER_CHROME_STORE_URL },
  { label: "App Store", href: VAULT_KEEPER_APP_STORE_URL }
];

/** `sameAs` payload of the Organization node: every entry has a visible link. */
export const ORGANIZATION_SAME_AS_URLS: ReadonlyArray<string> = ORGANIZATION_LINKS.map((link) => link.href);
