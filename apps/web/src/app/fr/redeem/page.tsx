import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import RedeemClient from "./RedeemClient";

const title = `Redeem your code | ${APP_NAME}`;
const description =
"Activate your VaultKeepR license code from AppSumo: verify your key and follow the steps to unlock Ultimate on every device.";

export const metadata: Metadata = {
  title,
  description,
  robots: {
    index: false,
    follow: false
  },
  alternates: {
    canonical: "/fr/redeem",
    languages: {
      "x-default": "/fr/redeem",
      en: "/redeem",
      fr: "/fr/redeem"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title,
    description,
    url: "/redeem"
  },
  twitter: {
    title,
    description
  }
};

export default async function RedeemPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Redeem", item: "/redeem" }]
        } />

      <RedeemClient />
    </>);
}
