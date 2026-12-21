import Link from "next/link";

export interface RelatedComparison {
  slug: string;
  name: string;
}

/** Cross-links between comparison pages of the same category (internal linking). */
export function RelatedComparisons({ heading, basePath, items }: {
  heading: string;
  basePath: "/compare" | "/fr/compare";
  items: RelatedComparison[];
}) {
  if (items.length === 0) return null;
  return (
    <section className="border-t pt-10" style={{ borderColor: "var(--vk-border)" }}>
      <h2 className="mb-6 text-2xl font-bold" style={{ color: "var(--vk-text)" }}>
        {heading}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.slug}>
            <Link
              href={`${basePath}/${item.slug}`}
              className="block rounded-xl border p-4 text-sm font-semibold transition-colors hover:border-vk-accent"
              style={{ borderColor: "var(--vk-border)", color: "var(--vk-text)" }}>
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
