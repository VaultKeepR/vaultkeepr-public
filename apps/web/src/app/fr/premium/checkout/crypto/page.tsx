import type { Metadata } from "next";
import CryptoCheckoutClient from "../../../../premium/checkout/crypto/CryptoCheckoutClient";

export const metadata: Metadata = {
  title: "Paiement Crypto | VaultKeepR",
  alternates: { canonical: "/fr/premium/checkout/crypto" },
  robots: { index: false, follow: false }
};

export default function CryptoCheckoutPageFr() {
  return <CryptoCheckoutClient />;
}
