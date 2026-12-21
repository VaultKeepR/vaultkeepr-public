import { getSiteOrigin } from "@/lib/siteUrl";

export interface BreadcrumbItem {
  name: string;
  item: string;
}






export function breadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: crumb.item
    }))
  };
}





export function BreadcrumbScript({
  items,
  nonce



}: {items: BreadcrumbItem[];nonce?: string;}) {
  const origin = getSiteOrigin();
  const resolved = items.map((item) => ({
    ...item,
    item: item.item.startsWith("http") ? item.item : `${origin}${item.item}`
  }));

  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(breadcrumbJsonLd(resolved))
      }} />);


}