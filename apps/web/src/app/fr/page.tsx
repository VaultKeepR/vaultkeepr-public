import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteKindFromHost, getAppOrigin } from "@/lib/siteHost";
import { getSiteOrigin } from "@/lib/siteUrl";
import { isComingSoonEnabled } from "@/lib/comingSoon";
import { fetchScorecardSnapshot } from "@/lib/scorecard";
import { HomeClient } from "../HomeClient";

const marketingTitle =
  "VaultKeepR : mots de passe sans email ni compte";
const marketingDescription =
  "VaultKeepR chiffre vos mots de passe sur votre appareil : pas d'email, pas de compte. Clients et SDK open source, auto-hébergement possible.";

// Même noeud Product que l'accueil EN, limité à l'offre gratuite réellement
// disponible sur /download. L'Organization est déclarée une seule fois dans le
// layout racine, d'où le manufacturer par @id.
const productJsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  "@id": `${getSiteOrigin()}/#product`,
  name: APP_NAME,
  description: marketingDescription,
  url: `${getSiteOrigin()}/fr`,
  brand: { "@type": "Brand", name: APP_NAME, url: getSiteOrigin() },
  manufacturer: { "@id": `${getSiteOrigin()}/#organization` },
  image: [`${getSiteOrigin()}/logos/vaultkeepr-shield-og.png`],
  category: "Gestionnaire de mots de passe",
  offers: {
    "@type": "Offer",
    name: "Gratuit",
    price: "0",
    priceCurrency: "EUR",
    availability: "https://schema.org/InStock",
    url: `${getSiteOrigin()}/download`
  }
};

export function generateMetadata(): Metadata {
  const origin = getSiteOrigin();
  const canonical = `${origin}/fr`;
  return {
    title: marketingTitle,
    description: marketingDescription,
    alternates: { canonical, languages: { "x-default": `${origin}/`, en: `${origin}/`, fr: `${origin}/fr` } },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["en_US"],
      locale: "fr_FR",
      title: marketingTitle,
      description: marketingDescription,
      url: canonical
    },
    twitter: {
      card: "summary_large_image",
      title: marketingTitle,
      description: marketingDescription
    }
  };
}

export default async function HomeFr() {
  const h = await headers();
  const host =
  h.get("x-forwarded-host")?.split(":")[0] ?? h.get("host")?.split(":")[0] ?? "";
  const siteKind = getSiteKindFromHost(host);
  const vaultAppOrigin = getAppOrigin();
  const comingSoon = isComingSoonEnabled();
  const scorecard = comingSoon ? null : await fetchScorecardSnapshot();

  const finalAppOrigin = siteKind === "combined" ? "" : vaultAppOrigin;
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <HomeClient siteKind={siteKind} vaultAppOrigin={finalAppOrigin} comingSoon={comingSoon} scorecard={scorecard} />
    </>);

}