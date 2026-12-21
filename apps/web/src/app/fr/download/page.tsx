import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import DownloadClient from "../../download/DownloadClient";

const title = `Télécharger VaultKeepR (Extension + Mobile) | ${APP_NAME}`;
const description =
  "Téléchargez l'extension Chrome VaultKeepR et l'app iOS. Gestionnaire de mots de passe zero-knowledge et décentralisé.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/fr/download",
    languages: {
      "x-default": "/download",
      en: "/download",
      fr: "/fr/download"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title,
    description,
    url: "/fr/download",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default function DownloadFrPage() {
  return <DownloadClient />;
}