import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import DownloadClient from "./DownloadClient";

const title = "Download Password Manager App & Extension";
const brandedTitle = `Download ${APP_NAME}: Zero-Knowledge Password Manager`;
const description =
  "Download VaultKeepR: no sign-up required. Chrome extension, iOS & Android. 100% local encryption, decentralized IPFS sync. Open-source clients, free to start.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/download",
    languages: {
      "x-default": "/download",
      en: "/download",
      fr: "/fr/download"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: brandedTitle,
    description,
    url: "/download",
  },
  twitter: {
    card: "summary_large_image",
    title: brandedTitle,
    description
  }
};

export default async function DownloadPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Download", item: "/download" }]
        } />

      <DownloadClient />
    </>);

}
