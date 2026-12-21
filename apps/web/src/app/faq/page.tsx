import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { en } from "@vaultkeepr/i18n";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { FaqBody } from "./FaqBody";

const title = `Frequently Asked Questions | ${APP_NAME}`;
const description =
  "How VaultKeepR encrypts on-device, how gas fees work, account recovery, and more. Straight answers about the zero-knowledge architecture.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/faq",
    languages: { "x-default": "/faq", en: "/faq", fr: "/fr/faq" }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title,
    description,
    url: "/faq"
  },
  twitter: {
    card: "summary_large_image",
    title,
    description
  }
};

export default function FaqPage() {
  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-screen antialiased"
      style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}>

      <LandingHeader />
      <FaqBody dict={en} />
      <LandingFooter />
    </main>);
}
