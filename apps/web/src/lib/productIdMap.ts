


























import type { PremiumTier } from "@vaultkeepr/premium";

export type Billing = "month" | "year";

export type PaidTier = Exclude<PremiumTier, "free">;

export interface ProductMapping {
  tier: PaidTier;
  billing: Billing;
  platform: "ios" | "android";
}


const APPLE_PRODUCT_MAP: Record<string, ProductMapping> = {
  "com.vaultkeeper.app.premium.monthly": { tier: "premium", billing: "month", platform: "ios" },
  "com.vaultkeeper.app.premium.yearly": { tier: "premium", billing: "year", platform: "ios" },
  "com.vaultkeeper.app.pro.monthly": { tier: "cloud_pro", billing: "month", platform: "ios" },
  "com.vaultkeeper.app.pro.yearly": { tier: "cloud_pro", billing: "year", platform: "ios" },
  "com.vaultkeeper.app.ultimate.monthly": { tier: "ultimate", billing: "month", platform: "ios" },
  "com.vaultkeeper.app.ultimate.yearly": { tier: "ultimate", billing: "year", platform: "ios" }
};





const ANDROID_PRODUCT_MAP: Record<string, ProductMapping> = {
  "premium::p1-monthly": { tier: "premium", billing: "month", platform: "android" },
  "premium::p1-yearly": { tier: "premium", billing: "year", platform: "android" },
  "pro::p2-monthly": { tier: "cloud_pro", billing: "month", platform: "android" },
  "pro::p2-yearly": { tier: "cloud_pro", billing: "year", platform: "android" },
  "ultimate::p1-ultimate": { tier: "ultimate", billing: "month", platform: "android" },
  "ultimate::p2-ultimate": { tier: "ultimate", billing: "year", platform: "android" }
};





export function resolveAppleProduct(productId: string): ProductMapping | null {
  if (!productId) return null;
  return APPLE_PRODUCT_MAP[productId.trim()] ?? null;
}






export function resolveAndroidProduct(
productId: string,
basePlanId: string | undefined | null)
: ProductMapping | null {
  if (!productId || !basePlanId) return null;
  const key = `${productId.trim()}::${basePlanId.trim()}`;
  return ANDROID_PRODUCT_MAP[key] ?? null;
}





export function resolveProduct(
productId: string,
basePlanId?: string | null)
: ProductMapping | null {
  return (
    resolveAppleProduct(productId) ??
    resolveAndroidProduct(productId, basePlanId ?? null));

}


export function listKnownProductIds(): string[] {
  return [
  ...Object.keys(APPLE_PRODUCT_MAP),
  ...Object.keys(ANDROID_PRODUCT_MAP)];

}