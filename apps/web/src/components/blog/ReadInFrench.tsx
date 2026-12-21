import Link from "next/link";

// "Lire en français" block of the article template: it gives every English
// article an explicit path to the French side of the site, whose internal
// links were scarce (SEO fixes 2026-12-13, P2.1). Every target below answers
// 200 directly: `/fr/blog/<slug>` answers 308 to the English path, so no
// article link is ever guessed.
export const FRENCH_TARGETS = [
  { href: "/fr", label: "VaultKeepR en français" },
  { href: "/fr/gestionnaire-mots-de-passe", label: "Le guide du gestionnaire de mots de passe" },
  { href: "/fr/migrate", label: "Guides de migration" },
  { href: "/fr/support", label: "Support et FAQ" },
  { href: "/fr/download", label: "Télécharger VaultKeepR" }
] as const;

export function ReadInFrench() {
  return (
    <aside className="vk-fr-block vk-reveal" aria-label="Lire en français" style={{ marginTop: 32 }}>
      <h2 style={{ margin: "0 0 10px", fontSize: "1.1rem" }}>Lire en français</h2>
      <p style={{ margin: "0 0 10px" }}>
        VaultKeepR publie aussi ses guides en français : gestionnaire de mots de passe, migration
        depuis un autre coffre, support et téléchargement.
      </p>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {FRENCH_TARGETS.map((target) => (
          <li key={target.href}>
            <Link href={target.href} hrefLang="fr" lang="fr">
              {target.label}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
