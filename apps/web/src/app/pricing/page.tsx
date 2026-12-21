import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { PRICING_UPDATED } from "@/lib/seoDates";
import PricingClient from "./PricingClient";

const title = `Pricing: Free Forever, Premium from €2.49/month | ${APP_NAME}`;
const description =
  `${APP_NAME} is free forever without email or tracking. Upgrade to Premium for encrypted cloud backup, TOTP 2FA and Shamir recovery.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/pricing",
    languages: {
      "x-default": "/pricing",
      en: "/pricing",
      fr: "/fr/pricing"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title,
    description,
    url: "/pricing",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default async function PricingPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      "@type": "Product",
      "@id": `${origin}/pricing#product`,
      name: `${APP_NAME} Premium`,
      description: "Zero-knowledge password manager with encrypted cloud backup, TOTP 2FA, and Shamir recovery.",
      brand: { "@type": "Brand", name: APP_NAME },
      image: [`${origin}/logos/vaultkeepr-shield-og.png`],
      offers: [
      { "@type": "Offer", name: "Premium", price: "2.49", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "2.49", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/premium` },
      { "@type": "Offer", name: "Cloud Pro", price: "3.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "3.99", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/premium` },
      { "@type": "Offer", name: "Ultimate", price: "6.99", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "6.99", priceCurrency: "EUR", billingDuration: "P1M" }, availability: "https://schema.org/InStock", url: `${origin}/premium` },
      { "@type": "Offer", name: "Lifetime", price: "299", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: "299", priceCurrency: "EUR" }, availability: "https://schema.org/InStock", url: `${origin}/premium/checkout/crypto` }]

    },
    {
      "@type": "WebPage",
      "@id": `${origin}/pricing#webpage`,
      url: `${origin}/pricing`,
      name: `${APP_NAME} Pricing`,
      inLanguage: "en-US",
      dateModified: PRICING_UPDATED,
      isPartOf: { "@id": `${origin}/#website` }
    }]

  };

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Pricing", item: "/pricing" }]
        } />

      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <PricingClient locale="en" />
    </>);

}
