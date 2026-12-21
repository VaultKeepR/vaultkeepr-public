import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { images: [{ url: "/opengraph-image" }],
    locale: "fr_FR",
  }
};

export default function FrLayout({
  children
}: Readonly<{children: React.ReactNode;}>) {
  return children;
}
