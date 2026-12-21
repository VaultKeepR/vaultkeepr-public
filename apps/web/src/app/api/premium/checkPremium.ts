import { getPremiumStore, findLicenseByWallet, findLicenseByKey, persistPremiumStore } from "./store";












export function isWalletPremium(walletAddress: string, licenseKey?: string): boolean {
  const normalized = walletAddress.trim().toLowerCase();


  const store = getPremiumStore();
  const premiumUntil = store.get(normalized);
  if (premiumUntil) {
    const expiresAt = new Date(premiumUntil).getTime();
    if (!Number.isNaN(expiresAt) && expiresAt > Date.now()) return true;
  }


  const license = findLicenseByWallet(normalized);
  if (license) {
    const licExpires = new Date(license.record.premiumUntil).getTime();
    if (!Number.isNaN(licExpires) && licExpires > Date.now()) return true;
  }


  if (licenseKey) {
    const directLicense = findLicenseByKey(licenseKey);
    if (directLicense) {
      const keyExpires = new Date(directLicense.record.premiumUntil).getTime();
      if (!Number.isNaN(keyExpires) && keyExpires > Date.now()) {

        directLicense.record.walletAddress = normalized;
        store.set(normalized, directLicense.record.premiumUntil);
        persistPremiumStore();
        console.log(`[checkPremium] Auto-linked wallet ${normalized.slice(0, 10)}… to license`);
        return true;
      }
    }
  }

  return false;
}