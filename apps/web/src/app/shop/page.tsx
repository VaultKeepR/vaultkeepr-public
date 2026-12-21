import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import ShopClient from "./ShopClient";

const title = `Official NFC Keychain Hardware Store | ${APP_NAME}`;
const description =
  "Get your official VaultKeepR NTAG215 NFC Keychain. Premium 3D-printed, battery-free hardware key to instantly unlock your vault.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/shop",
    languages: {
      "x-default": "/shop",
      en: "/shop",
      fr: "/fr/shop"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title,
    description,
    url: "/shop"
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default function ShopPage() {
  return <ShopClient />;
}