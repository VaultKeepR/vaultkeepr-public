import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";

export const metadata: Metadata = {
  title: "Download Apps & Extension",
  description: `Download ${APP_NAME} for Chrome, iOS, Android, and Web. Zero-knowledge password manager with decentralized IPFS sync.`,
  alternates: {
    canonical: `${getSiteOrigin()}/download`
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    locale: "en_US",
    title: `Download ${APP_NAME}`,
    description: `Download ${APP_NAME} for Chrome, iOS, Android, and Web. Zero-knowledge password manager with decentralized IPFS sync.`,
    url: `${getSiteOrigin()}/download`,
  },
  twitter: {
    card: "summary_large_image",
    title: `Download ${APP_NAME}`,
    description: `Download ${APP_NAME} for Chrome, iOS, Android, and Web. Zero-knowledge password manager with decentralized IPFS sync.`
  }
};

export default function DownloadLayout({
  children


}: {children: React.ReactNode;}) {
  return children;
}