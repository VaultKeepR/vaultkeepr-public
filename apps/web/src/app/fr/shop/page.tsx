import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import ShopClientFr from "../../shop/fr/ShopClientFr";

const title = `Boutique Officielle Porte-clés NFC | ${APP_NAME}`;
const description =
  "Commandez votre porte-clés NFC VaultKeepR NTAG215 officiel. Impression 3D premium, sans batterie, clé physique de sécurité.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/fr/shop",
    languages: {
      "x-default": "/shop",
      en: "/shop",
      fr: "/fr/shop"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title: `Boutique Officielle Porte-clés NFC | ${APP_NAME}`,
    description,
    url: "/fr/shop"
  },
  twitter: {
    card: "summary_large_image",
    title: `Boutique Officielle Porte-clés NFC | ${APP_NAME}`,
    description
  }
};

export default function ShopPageFr() {
  return <ShopClientFr />;
}
