import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import PremiumClient from "../../premium/PremiumClient";

const title = `Offres & Fonctionnalités Premium | ${APP_NAME}`;
const description =
  "Découvrez VaultKeepR Premium : synchronisation cloud chiffrée, 2FA TOTP et sauvegarde Shamir. La formule Lifetime se paie en crypto, sans KYC.";

export const metadata: Metadata = {
  title,
  description,
  // See app/premium/page.tsx: /fr/pricing is the indexed commercial page.
  robots: { index: false, follow: true },
  alternates: {
    canonical: "/fr/premium",
    languages: {
      "x-default": "/premium",
      en: "/premium",
      fr: "/fr/premium"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title,
    description,
    url: "/fr/premium"
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default async function PremiumFrPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${origin}/fr/premium#product`,
    name: `${APP_NAME} Premium`,
    description,
    brand: { "@type": "Brand", name: APP_NAME },
    image: [`${origin}/logos/vaultkeepr-shield-og.png`],
    offers: [
    { "@type": "Offer", name: "Premium", price: "2.49", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "2.49", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/fr/premium` },
    { "@type": "Offer", name: "Cloud Pro", price: "3.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "3.99", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/fr/premium` },
    { "@type": "Offer", name: "Ultimate", price: "6.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "6.99", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/fr/premium` },
    { "@type": "Offer", name: "Lifetime", price: "299", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "299", priceCurrency: "EUR" }, availability: "https://schema.org/InStock", url: `${origin}/premium/checkout/crypto` }]

  };

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Accueil", item: "/fr" },
        { name: "Premium", item: "/fr/premium" }]
        } />

      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />

      <PremiumClient />
    </>);

}
