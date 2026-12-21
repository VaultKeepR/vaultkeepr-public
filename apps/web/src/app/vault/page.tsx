import type { Metadata } from "next";
import { VaultProviders } from "./VaultProviders";

export const metadata: Metadata = {
  title: "VaultKeepR — Vault",
  robots: { index: false, follow: false }
};

export default function VaultPage() {
  return <VaultProviders />;
}
