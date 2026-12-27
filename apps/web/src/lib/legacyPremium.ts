import { isAddress } from "viem";
import { isWalletPremium } from "@/app/api/premium/checkPremium";

export const LEGACY_PREMIUM_REQUIRED_ERROR = "legacyErrorPremiumRequired";

/**
 * True when the account has an active paid licence. The check reads the server's premium and licence stores;
 * it never trusts a client-supplied flag. Both account addresses are checked because a licence can be bound to
 * the owner key (EOA) or to the Smart Account address. Premium, Cloud Pro and Ultimate all carry an active
 * premiumUntil, so any active paid tier grants digital inheritance.
 */
export function hasLegacyPremium(...addresses: Array<string | null | undefined>): boolean {
  const checked = new Set<string>();
  for (const raw of addresses) {
    if (typeof raw !== "string") continue;
    const candidate = raw.trim();
    if (!isAddress(candidate)) continue;
    const normalized = candidate.toLowerCase();
    if (checked.has(normalized)) continue;
    checked.add(normalized);
    if (isWalletPremium(normalized)) return true;
  }
  return false;
}
