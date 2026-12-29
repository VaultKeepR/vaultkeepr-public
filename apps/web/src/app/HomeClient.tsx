"use client";

import { useLocale } from "@/context/LocaleContext";
import dynamic from "next/dynamic";
import type { SiteKind } from "@/lib/siteHost";
import type { ScorecardSnapshot } from "@/lib/scorecard";
import { LandingFullPage } from "@/components/landing/LandingFullPage";

const ComingSoonPage = dynamic(
  () => import("@/components/landing/ComingSoonPage").then((m) => m.ComingSoonPage)
);

interface HomeClientProps {
  siteKind: SiteKind;
  vaultAppOrigin?: string;
  comingSoon?: boolean;
  scorecard?: ScorecardSnapshot | null;
}





export function HomeClient({
  siteKind,
  comingSoon = false,
  scorecard = null
}: HomeClientProps) {
  if (comingSoon) {
    return <ComingSoonPage />;
  }
  return <LandingFullPage scorecard={scorecard} />;
}