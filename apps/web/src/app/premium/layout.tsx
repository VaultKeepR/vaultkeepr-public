import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";

const description =
"Compare VaultKeepR Free and Premium: TOTP, alias domains, fragmented recovery, priority support, and more.";

export const metadata: Metadata = {
  title: "Premium Plans & Features",
  description,
  alternates: { canonical: "/premium" },
  openGraph: { images: [{ url: "/opengraph-image" }],
    locale: "en_US",
    title: `Premium Plans & Features | ${APP_NAME}`,
    description,
    url: "/premium"
  },
  twitter: {
    card: "summary_large_image",
    title: `Premium Plans & Features | ${APP_NAME}`,
    description
  }
};

export default function PremiumLayout({ children }: {children: React.ReactNode;}) {
  return children;
}