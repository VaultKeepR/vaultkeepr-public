"use client";

import { VaultProvider } from "@/lib/vault-web/VaultProvider";

import { VaultLocaleProvider } from "./i18n";
import { VaultApp } from "./VaultApp";

export function VaultProviders() {
  return (
    <VaultLocaleProvider>
      <VaultProvider>
        <VaultApp />
      </VaultProvider>
    </VaultLocaleProvider>
  );
}
