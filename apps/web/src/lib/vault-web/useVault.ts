"use client";

import { useContext } from "react";
import { VaultContext, type VaultContextValue, type WalletSignedAuth } from "./VaultProvider";

export type { WalletSignedAuth };

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used within VaultProvider");
  return ctx;
}
