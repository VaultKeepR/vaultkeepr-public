import { ORGANIZATION_LINKS } from "@/lib/organizationSameAs";
import type { Locale } from "@/context/LocaleContext";

/**
 * URLs the footer already renders as their own anchor (social icons, "Open
 * source" column). The full footer skips them here; the compact footer, which
 * has none of those blocks, renders the whole list so the Organization
 * `sameAs` block always mirrors a link that is actually on the page.
 *
 * Keep in sync with `SocialFooterIcons` and the landing footer groups.
 */
const ALREADY_LINKED_IN_FULL_FOOTER = new Set([
  "https://x.com/vaultkeepr_xyz",
  "https://github.com/VaultKeepR/vaultkeepr-public",
  "https://www.linkedin.com/company/vaultkeepr/",
  "https://infosec.exchange/@vaultkeepr"
]);

export function OrganizationLinks({
  locale,
  variant
}: {locale: Locale; variant: "full" | "compact";}) {
  const links =
    variant === "full" ?
      ORGANIZATION_LINKS.filter((link) => !ALREADY_LINKED_IN_FULL_FOOTER.has(link.href)) :
      ORGANIZATION_LINKS;

  const label = locale === "fr" ? "Retrouvez-nous" : "Find us";

  return (
    <div className={variant === "full" ? "mt-5" : "mt-3 w-full"}>
      <div
        className="text-[11px] uppercase tracking-[0.16em]"
        style={{ color: "var(--vk-text-faint)", fontFamily: "var(--vk-mono)" }}
      >
        {label}
      </div>
      <ul
        className={`mt-2 flex flex-wrap gap-x-4 gap-y-1 list-none p-0 m-0 ${variant === "full" ? "text-[13px]" : "text-[12px]"}`}
        style={{ color: "var(--vk-text-muted)" }}>
        {links.map((link) =>
          <li key={link.href}>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              {link.label}
            </a>
          </li>
        )}
      </ul>
    </div>);
}
