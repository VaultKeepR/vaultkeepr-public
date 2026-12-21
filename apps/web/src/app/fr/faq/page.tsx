import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import { fr } from "@vaultkeepr/i18n";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { FaqBody } from "../../faq/FaqBody";

const title = `Questions Fréquentes | ${APP_NAME}`;
const description =
  "Chiffrement sur l'appareil, frais de réseau, récupération de compte : des réponses directes sur l'architecture zero-knowledge de VaultKeepR.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/fr/faq",
    languages: { "x-default": "/faq", en: "/faq", fr: "/fr/faq" }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["en_US"],
    locale: "fr_FR",
    title,
    description,
    url: "/fr/faq"
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default function FaqFrPage() {
  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-screen antialiased"
      style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}>

      <LandingHeader />
      <FaqBody dict={fr} linkLabel="Lien direct vers cette question" />
      <LandingFooter />
    </main>);
}
