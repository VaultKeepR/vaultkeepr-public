import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Password manager security & zero-knowledge blog | VaultKeepR",
  description:
    "Guides on password manager security, zero-knowledge encryption and self-hosted vaults — compare tools and migrate without an email account.",
  alternates: { canonical: "/blog" }
};

// The blog is English-only; FR visitors get the same articles.
export const dynamic = "force-dynamic";

export default function BlogFrIndexPage() {
  permanentRedirect("/blog");
}