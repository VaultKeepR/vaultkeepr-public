import { parseTier, type PremiumTier } from "@vaultkeepr/premium";
import {
  getPremiumStore,
  findLicenseByWallet,
  findLicenseByKey,
  persistLicenseKeysStore,
  persistPremiumStore,
} from "./store";

const TIER_RANK: Record<PremiumTier, number> = {
  free: 0,
  premium: 1,
  cloud_pro: 2,
  ultimate: 3,
};

function isActive(until: string | null | undefined): boolean {
  if (!until) return false;
  const expiresAt = new Date(until).getTime();
  return !Number.isNaN(expiresAt) && expiresAt > Date.now();
}

/** Palier payant actif du portefeuille, ou "free". */
export function getWalletTier(walletAddress: string): PremiumTier {
  const normalized = walletAddress.trim().toLowerCase();
  if (!normalized) return "free";

  let tier: PremiumTier = "free";
  const license = findLicenseByWallet(normalized);
  if (license && isActive(license.record.premiumUntil)) {
    tier = parseTier(license.record.tier ?? "premium");
  }
  const premiumUntil = getPremiumStore().get(normalized);
  if (isActive(premiumUntil) && TIER_RANK[tier] < TIER_RANK.premium) {
    tier = "premium";
  }
  return tier;
}

export function isWalletPremium(walletAddress: string, licenseKey?: string): boolean {
  const normalized = walletAddress.trim().toLowerCase();
  if (!normalized) return false;

  if (getWalletTier(normalized) !== "free") return true;

  if (licenseKey) {
    const directLicense = findLicenseByKey(licenseKey);
    if (!directLicense || !isActive(directLicense.record.premiumUntil)) return false;
    const bound = (directLicense.record.walletAddress || "").trim().toLowerCase();
    if (bound && bound !== normalized) return false;
    if (!bound) {
      directLicense.record.walletAddress = normalized;
      getPremiumStore().set(normalized, directLicense.record.premiumUntil);
      persistLicenseKeysStore();
      persistPremiumStore();
    }
    return true;
  }

  return false;
}

/** Vrai si au moins une des adresses (compte, signataire) porte un palier payant actif. */
export function isAnyWalletPremium(...addresses: Array<string | null | undefined>): boolean {
  return addresses.some((address) => !!address && getWalletTier(address) !== "free");
}
