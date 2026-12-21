import type { Metadata } from "next";
import CryptoCheckoutClient from "./CryptoCheckoutClient";

export const metadata: Metadata = {
  title: "Crypto Checkout | VaultKeepR",
  alternates: { canonical: "/premium/checkout/crypto" },
  robots: { index: false, follow: false }
};

export default function CryptoCheckoutPage() {
  return <CryptoCheckoutClient />;
}