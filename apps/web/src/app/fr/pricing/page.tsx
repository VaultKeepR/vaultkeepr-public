import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import PricingClient from "../../pricing/PricingClient";

const title = `Tarifs | Gratuit à vie, Premium dès 2,49 €/mois | ${APP_NAME}`;
const description =
  `${APP_NAME} est gratuit à vie sans email ni pistage. Activez Premium pour la sauvegarde cloud chiffrée, TOTP 2FA et la récupération Shamir.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/fr/pricing",
    languages: {
      "x-default": "/pricing",
      en: "/pricing",
      fr: "/fr/pricing"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title,
    description,
    url: "/fr/pricing",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default async function PricingPageFr() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
    {
      "@type": "Product",
      name: `${APP_NAME} Premium`,
      description: "Gestionnaire de mots de passe zero-knowledge avec sauvegarde cloud chiffrée, 2FA TOTP et récupération Shamir.",
      brand: { "@type": "Brand", name: APP_NAME },
      image: [`${origin}/logos/vaultkeepr-shield-og.png`],
      offers: [
      { "@type": "Offer", name: "Premium", price: "2.49", priceCurrency: "EUR", availability: "https://schema.org/InStock", url: `${origin}/fr/premium` },
      { "@type": "Offer", name: "Cloud Pro", price: "3.99", priceCurrency: "EUR", availability: "https://schema.org/InStock", url: `${origin}/fr/premium` },
      { "@type": "Offer", name: "Ultimate", price: "6.99", priceCurrency: "EUR", availability: "https://schema.org/InStock", url: `${origin}/fr/premium` },
      { "@type": "Offer", name: "Lifetime", price: "299", priceCurrency: "EUR", availability: "https://schema.org/InStock", url: `${origin}/fr/premium/checkout/crypto` }]

    }]

  };

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/fr" },
        { name: "Pricing", item: "/fr/pricing" }]
        } />

      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <PricingClient locale="fr" />
    </>);

}
