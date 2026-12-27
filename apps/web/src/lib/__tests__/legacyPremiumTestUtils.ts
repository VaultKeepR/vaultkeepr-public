import { getPremiumStore } from "@/app/api/premium/store";

const DAY_MS = 24 * 60 * 60 * 1000;

export function grantLegacyPremium(...addresses: string[]): void {
  const until = new Date(Date.now() + DAY_MS).toISOString();
  const store = getPremiumStore();
  for (const address of addresses) store.set(address.trim().toLowerCase(), until);
}

export function expireLegacyPremium(...addresses: string[]): void {
  const until = new Date(Date.now() - DAY_MS).toISOString();
  const store = getPremiumStore();
  for (const address of addresses) store.set(address.trim().toLowerCase(), until);
}
