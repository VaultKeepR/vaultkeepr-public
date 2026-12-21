/**
 * LotsDirectory ownership badge: the directory crawls the anchor to verify the
 * site. The claim token in the image URL is a public verification token (the
 * page must ship it), not a secret. Width and height attributes are kept so the
 * footer never shifts once the SVG loads; the CSS only scales the rendered size
 * down to stay understated.
 */
export function LotsDirectoryBadge() {
  return (
    <a
      href="https://lots.directory/products/zero-knowledge-password-manager-no-account-vaultkeepr"
      target="_blank"
      rel="noopener noreferrer"
      className="vk-lots-badge"
      aria-label="Verified on LotsDirectory"

    >
      <img
        src="https://lots.directory/badge/vaultkeepr/verified.svg?claim=ldc-cccf404187a256ceb7dfea14"
        alt="Verified on LotsDirectory"
        width={210}
        height={52}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer" />
    </a>);

}
