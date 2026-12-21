import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import PremiumClient from "./PremiumClient";

const title = `Premium Zero-Knowledge Plans | ${APP_NAME}`;
const description =
"Choose your VaultKeepR Premium plan: secure cloud storage, TOTP secrets and Shamir fragmented recovery. Lifetime is payable in crypto.";

export const metadata: Metadata = {
  title,
  description,
  // /pricing carries the full plan comparison and is the canonical commercial
  // page in the sitemap. /premium stays as the plan-card funnel but must not
  // compete with it for the same intent. Not a redirect: the header nav,
  // pricing CTA and in-app billing links all point here.
  robots: { index: false, follow: true },
  alternates: {
    canonical: "/premium",
    languages: {
      "x-default": "/premium",
      en: "/premium",
      fr: "/fr/premium"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title,
    description,
    url: "/premium"
  },
  twitter: {
    title,
    description
  }
};

export default async function PremiumPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${origin}/premium#product`,
    name: `${APP_NAME} Premium`,
    description,
    brand: { "@type": "Brand", name: APP_NAME },
    image: [`${origin}/logos/vaultkeepr-shield-og.png`],
    offers: [
    { "@type": "Offer", name: "Premium", price: "2.49", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "2.49", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/premium` },
    { "@type": "Offer", name: "Cloud Pro", price: "3.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "3.99", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/premium` },
    { "@type": "Offer", name: "Ultimate", price: "6.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "6.99", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/premium` },
    { "@type": "Offer", name: "Lifetime", price: "299", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "299", priceCurrency: "EUR" }, availability: "https://schema.org/InStock", url: `${origin}/premium/checkout/crypto` }]

  };

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Premium", item: "/premium" }]
        } />

      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />

      <PremiumClient />
    </>);

}
