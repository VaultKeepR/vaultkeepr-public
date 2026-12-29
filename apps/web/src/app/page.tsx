import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME, APP_SLOGAN } from "@/lib/branding";
import { getSiteKindFromHost, getAppOrigin } from "@/lib/siteHost";
import { getSiteOrigin } from "@/lib/siteUrl";
import { isComingSoonEnabled } from "@/lib/comingSoon";
import { fetchScorecardSnapshot } from "@/lib/scorecard";
import { HomeClient } from "./HomeClient";

const marketingTitle =
  "VaultKeepR: Zero-Knowledge Password Manager, No Account";
const marketingDescription =
  "VaultKeepR, the zero-knowledge password manager with no email or account. Encrypt locally, sync via IPFS or self-host. Free on Chrome, iOS and Android.";

// Product node for the free tier: the Organization declared once in the root
// layout carries the brand entity, this one describes what is on offer. The
// offer stays limited to the free plan actually available on /download.
const productJsonLd = {
  "@context": "https://schema.org",
  "@type": "Product",
  "@id": `${getSiteOrigin()}/#product`,
  name: APP_NAME,
  description: marketingDescription,
  url: `${getSiteOrigin()}/`,
  brand: { "@type": "Brand", name: APP_NAME, url: getSiteOrigin() },
  manufacturer: { "@id": `${getSiteOrigin()}/#organization` },
  image: [`${getSiteOrigin()}/logos/vaultkeepr-shield-og.png`],
  category: "Password manager",
  offers: {
    "@type": "Offer",
    name: "Free",
    price: "0",
    priceCurrency: "EUR",
    availability: "https://schema.org/InStock",
    url: `${getSiteOrigin()}/download`
  }
};

export function generateMetadata(): Metadata {
  const origin = getSiteOrigin();
  const canonical = `${origin}/`;
  return {
    title: marketingTitle,
    description: marketingDescription,
    alternates: {
      canonical,
      languages: { "x-default": `${origin}/`, en: `${origin}/`, fr: `${origin}/fr` }
    },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["fr_FR"],
      locale: "en_US",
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

export default async function Home() {
  const h = await headers();
  const host =
  h.get("x-forwarded-host")?.split(":")[0] ??
  h.get("host")?.split(":")[0] ??
  "";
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
      <HomeClient
        siteKind={siteKind}
        vaultAppOrigin={finalAppOrigin}
        comingSoon={comingSoon}
        scorecard={scorecard} />
    </>);
}