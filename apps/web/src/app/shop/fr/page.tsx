import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import ShopClientFr from "./ShopClientFr";

const title = `Boutique Officielle Porte-clés NFC | ${APP_NAME}`;
const description = "Commandez votre porte-clés NFC VaultKeepR NTAG215 officiel. Impression 3D premium, sans batterie, clé physique de sécurité pour déverrouiller votre coffre.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/shop/fr",
    languages: {
      en: "/shop",
      fr: "/shop/fr"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title,
    description,
    url: "/shop/fr"
  },
  twitter: {
    title,
    description
  }
};

export default function ShopPageFr() {
  return <ShopClientFr />;
}