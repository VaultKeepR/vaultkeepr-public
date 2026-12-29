import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME, APP_SLOGAN } from "@/lib/branding";
import { isComingSoonEnabled } from "@/lib/comingSoon";
import { fetchScorecardSnapshot } from "@/lib/scorecard";
import { LandingFullPage } from "@/components/landing/LandingFullPage";
import { ComingSoonPage } from "@/components/landing/ComingSoonPage";

const landingTitle = `${APP_NAME} | ${APP_SLOGAN}`;
const landingDescription =
"Zero-knowledge password manager: encrypted vault, TOTP, IPFS backup, browser extension and iOS. Your keys, your data.";

export async function generateMetadata(): Promise<Metadata> {
  const comingSoon = isComingSoonEnabled();
  return {
    title: comingSoon ? `${APP_NAME} | Coming soon` : landingTitle,
    description: comingSoon ? "VaultKeepR public launch is in preparation. Decentralized password manager. Stay tuned." : landingDescription,
    robots: { index: false, follow: false },
    alternates: { canonical: "/" },
    openGraph: { images: [{ url: "/opengraph-image" }],
      type: "website",
      alternateLocale: ["fr_FR"],
      locale: "en_US",
      title: comingSoon ? `${APP_NAME} | Coming soon` : landingTitle,
      description: comingSoon ? "VaultKeepR public launch is in preparation." : landingDescription,
      url: "/"
    },
    twitter: {
      title: comingSoon ? `${APP_NAME} | Coming soon` : landingTitle,
      description: comingSoon ? "VaultKeepR public launch is in preparation." : landingDescription
    }
  };
}

export default async function LandingRoute() {
  if (isComingSoonEnabled()) {
    return <ComingSoonPage />;
  }
  const scorecard = await fetchScorecardSnapshot();
  return <LandingFullPage scorecard={scorecard} />;
}