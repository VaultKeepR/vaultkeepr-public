import type { PremiumTier } from "@vaultkeepr/premium";
import type { WalletSignedAuth } from "@/lib/vault-web/useVault";
import { vaultApiBase } from "@/lib/vault-web/vaultApiBase";

export interface WalletPremiumStatus {
  premiumUntil: string | null;
  tier: PremiumTier;
  licenseKey: string | null;
}

export function premiumStatusQuery(walletAddress: string, auth: WalletSignedAuth): string {
  const params = new URLSearchParams();
  params.set("userId", walletAddress.trim().toLowerCase());
  params.set("signature", auth.signature);
  params.set("message", auth.message);
  return params.toString();
}

function parseTier(raw: unknown): PremiumTier {
  return raw === "premium" || raw === "cloud_pro" || raw === "ultimate" ? raw : "free";
}

export async function fetchWalletPremiumStatus(
  walletAddress: string,
  signWalletAuth: () => Promise<WalletSignedAuth | null>
): Promise<WalletPremiumStatus | null> {
  const auth = await signWalletAuth();
  if (!auth) return null;
  try {
    const res = await fetch(`${vaultApiBase()}/api/premium?${premiumStatusQuery(walletAddress, auth)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { premiumUntil?: unknown; tier?: unknown; licenseKey?: unknown };
    return {
      premiumUntil: typeof data.premiumUntil === "string" ? data.premiumUntil : null,
      tier: parseTier(data.tier),
      licenseKey: typeof data.licenseKey === "string" ? data.licenseKey : null
    };
  } catch {
    return null;
  }
}
