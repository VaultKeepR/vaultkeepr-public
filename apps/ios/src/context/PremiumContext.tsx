"use client";

import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { ProductOrSubscription, Purchase } from "expo-iap";
import { useLocale } from "./LocaleContext";
import { isIapAvailable, iapModule } from "./iapBridge";
import * as premium from "../lib/premium";
import {
  getLicenseStatus,
  activateLicense,
  activateIAP,
  removeDevice as removeDeviceApi,
  isPremiumUntilValid as isValidUntil,
  parseTier,
  getPremiumStatus,
  chooseLicence,
  needsIdentityLicence,
  type IdentityLicence,
  type StoredKeyStatus,
  type DeviceInfo,
  type PremiumTier } from
"@vaultkeepr/premium";
import * as Application from "expo-application";
import { useWallet } from "./WalletContext";

// The .demo build exists for store-listing screenshots: premium is forced on.
const IS_DEMO_BUILD = (Application.applicationId || "").endsWith(".demo");

import { logger } from "@vaultkeepr/logger";
const PREMIUM_YEARLY_PRODUCT_ID = "com.vaultkeeper.app.premium.yearly";
const PREMIUM_MONTHLY_PRODUCT_ID = "com.vaultkeeper.app.premium.monthly";
const PRO_YEARLY_PRODUCT_ID = "com.vaultkeeper.app.pro.yearly";
const PRO_MONTHLY_PRODUCT_ID = "com.vaultkeeper.app.pro.monthly";
const ULTIMATE_YEARLY_PRODUCT_ID = "com.vaultkeeper.app.ultimate.yearly";
const ULTIMATE_MONTHLY_PRODUCT_ID = "com.vaultkeeper.app.ultimate.monthly";
const ALL_PRODUCT_IDS = [
PREMIUM_YEARLY_PRODUCT_ID, PREMIUM_MONTHLY_PRODUCT_ID,
PRO_YEARLY_PRODUCT_ID, PRO_MONTHLY_PRODUCT_ID,
ULTIMATE_YEARLY_PRODUCT_ID, ULTIMATE_MONTHLY_PRODUCT_ID];


const PREMIUM_API_URL = process.env.EXPO_PUBLIC_PREMIUM_API_URL?.trim() || "https://app.vaultkeepr.xyz";

type PurchaseWithExtras = Purchase & {
  expirationDateIOS?: number | string;
  transactionReceipt?: string;
  transactionId?: string;
  purchaseToken?: string;
  expiryTimeMillis?: number | string;
};

type PremiumContextValue = {
  isPremium: boolean;
  tier: PremiumTier;
  premiumUntil: string | null;
  loading: boolean;
  yearlyProduct: ProductOrSubscription | null;
  monthlyProduct: ProductOrSubscription | null;
  allProducts: ProductOrSubscription[];
  licenseKey: string | null;
  devices: DeviceInfo[];
  error: string | null;
  purchasePremium: (targetTier?: "premium" | "pro" | "ultimate", billing?: "year" | "month") => Promise<{ok: boolean;error?: string;}>;
  restorePurchases: () => Promise<{ok: boolean;error?: string;}>;
  activateLicenseKey: (key: string) => Promise<{ok: boolean;error?: string;}>;
  removeDevice: (deviceId: string) => Promise<{ok: boolean;error?: string;}>;
  refresh: () => Promise<void>;
};

const PremiumContext = createContext<PremiumContextValue | null>(null);

export function usePremium(): PremiumContextValue {
  const ctx = useContext(PremiumContext);
  if (!ctx) throw new Error("usePremium must be used within PremiumProvider");
  return ctx;
}

async function refreshPremiumFromIAP(): Promise<string | null> {
  if (!isIapAvailable || !iapModule) return null;
  try {
    const subs = await iapModule.getActiveSubscriptions(ALL_PRODUCT_IDS);
    const active = subs.find(
      (s) => s.isActive && ALL_PRODUCT_IDS.includes(s.productId)
    );
    if (!active?.expirationDateIOS) return null;
    const ts = active.expirationDateIOS;
    const until = new Date(ts < 1e12 ? ts * 1000 : ts).toISOString();
    await premium.setStoredPremiumUntil(until);
    return until;
  } catch {
    return null;
  }
}

export function PremiumProvider({ children }: {children: ReactNode;}) {
  const { t } = useLocale();
  const { address } = useWallet();
  const userId = address?.toLowerCase() || null;


  const DEV_FORCE_PREMIUM = __DEV__ && true;
  const devPremiumUntil = DEV_FORCE_PREMIUM ?
  new Date(Date.now() + 365 * 86400000).toISOString() :
  null;

  const [premiumUntil, setPremiumUntil] = useState<string | null>(devPremiumUntil);
  const [tier, setTier] = useState<PremiumTier>(DEV_FORCE_PREMIUM ? "ultimate" : "free");
  const [loading, setLoading] = useState(!DEV_FORCE_PREMIUM);
  const [yearlyProduct, setYearlyProduct] = useState<ProductOrSubscription | null>(null);
  const [monthlyProduct, setMonthlyProduct] = useState<ProductOrSubscription | null>(null);
  const [allProducts, setAllProducts] = useState<ProductOrSubscription[]>([]);
  const [licenseKey, setLicenseKeyState] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const isPremium = IS_DEMO_BUILD || premium.isPremiumUntilValid(premiumUntil);

  const load = useCallback(async () => {
    if (DEV_FORCE_PREMIUM) {setLoading(false);return;}
    setError(null);
    try {
      const deviceId = await premium.getStoredDeviceId();
      const storedKey = await premium.getStoredLicenseKey();
      const local = await premium.getStoredPremiumUntil();
      // Achat App Store : une source à part de la clé (un renouvellement peut ne pas être encore connu du serveur).
      const iapUntil = await refreshPremiumFromIAP();

      // 1. La clé enregistrée, jugée par le serveur : sa date mémorisée ne compte pas.
      let keyStatus: StoredKeyStatus | null = null;
      if (storedKey && PREMIUM_API_URL) {
        const res = await getLicenseStatus(PREMIUM_API_URL, storedKey, deviceId);
        keyStatus = res.ok ?
          {ok: true, premiumUntil: res.premiumUntil, tier: res.tier, devices: res.devices} :
          {ok: false, httpStatus: res.httpStatus};
      if (!res.ok && __DEV__) logger.warn("[Premium] license status error, keeping the last known date:", res.error, res.httpStatus);
      }

      // 2. Licence du compte, prouvée à l'instant : seulement si la clé manque, est expirée ou refusée.
      let identity: IdentityLicence = null;
      if (userId && PREMIUM_API_URL && needsIdentityLicence(storedKey, keyStatus)) {
        try {
          // The server returns the licence key of this identity only to a caller that proves the identity.
          // The proof is signed now, with the account key (no delegation, nothing stored).
          const { ownerProofOrNull } = await import("../sync/ownerProof");
          const proof = await ownerProofOrNull(userId, "licence");
          identity = await getPremiumStatus(PREMIUM_API_URL, userId, proof ?? undefined);
        } catch (e) {
          logger.warn("[Premium] identity licence check failed:", e);
        }
      }

      // 3. Décision commune (packages/premium, règle du 2026-10-17).
      const choice = chooseLicence({storedKey, keyStatus, identity, iapUntil, localUntil: local});
      if (choice.key && choice.key !== storedKey) {
        await premium.setStoredLicenseKey(choice.key);
      }
      if (choice.adoptedKey && choice.key) {
        // The account's licence replaces an expired or unknown key: register this device on it.
        try {
          await activateLicense(PREMIUM_API_URL, choice.key, deviceId, "ios", "iOS App", userId ?? undefined);
        } catch (e) {
          logger.warn("[Premium] device registration after licence switch failed:", e);
        }
      }
      setLicenseKeyState(choice.key);
      setPremiumUntil(choice.until);
      setTier(IS_DEMO_BUILD ? "ultimate" : isValidUntil(choice.until) ? choice.tier : "free");
      setDevices(choice.devices);
      await premium.setStoredPremiumUntil(choice.until ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (DEV_FORCE_PREMIUM) {
      setLoading(false);
      return () => {};
    }
    if (!isIapAvailable || !iapModule) {
      load();
      setLoading(false);
      return () => {};
    }
    const mod = iapModule;
    let cancelled = false;
    (async () => {
      try {
        await mod.initConnection();
        if (cancelled) return;





        try {
          const pending = await mod.getPendingTransactionsIOS();
          if (pending && pending.length > 0) {
            logger.debug(`[IAP] Found ${pending.length} pending transaction(s), finishing them...`);
            for (const tx of pending) {
              try {
                await mod.finishTransaction({ purchase: tx, isConsumable: false });
              } catch {}
            }
          }
        } catch (e) {
          logger.warn("[IAP] getPendingTransactions error:", e);
        }

        const result = await mod.fetchProducts({
          skus: ALL_PRODUCT_IDS,
          type: "subs"
        });
        if (cancelled) return;
        const products = result ?? [];
        logger.debug(`[IAP] fetchProducts returned ${products.length} product(s):`, products.map((p: any) => `${p.id} → ${p.localizedPrice || p.price}`));
        if (products.length === 0) {
          logger.warn("[IAP] No products returned! Check: 1) Paid Apps Agreement signed 2) Products in 'Ready to Submit' status 3) Bundle ID matches 4) Wait 24h after creating products");
        }
        setAllProducts(products);
        setYearlyProduct(products.find((x) => x.id === PREMIUM_YEARLY_PRODUCT_ID) ?? null);
        setMonthlyProduct(products.find((x) => x.id === PREMIUM_MONTHLY_PRODUCT_ID) ?? null);
        await load();
      } catch (e) {
        logger.warn("[IAP] initConnection error:", e);
        if (!cancelled) {await load();setLoading(false);}
      }
    })();
    return () => {
      cancelled = true;
      try {mod.endConnection();} catch {}
    };
  }, [load]);


  const syncIapWithServer = useCallback(async (purchase: Purchase) => {
    if (!PREMIUM_API_URL) return;
    const deviceId = await premium.getStoredDeviceId();
    const p = purchase as PurchaseWithExtras;


    let receipt: string = p.transactionReceipt || p.purchaseToken || "";
    if (!receipt && iapModule && p.transactionId) {
      try {

        const jws = (await (iapModule as Record<string, Function>).getTransactionJWSIOS?.(p.transactionId)) ?? (
        await (iapModule as Record<string, Function>).getTransactionJwsIOS?.(p.transactionId));
        if (jws) receipt = jws;
      } catch {

      }
    }

    if (!receipt) {
      logger.warn("[IAP] No receipt/JWS available — skipping server sync");
      return;
    }

    try {
      const res = await activateIAP(
        PREMIUM_API_URL,
        receipt,
        deviceId,
        "iOS Device"
      );
      if (res.ok && res.licenseKey) {
        await premium.setStoredLicenseKey(res.licenseKey);
        setLicenseKeyState(res.licenseKey);
        if (res.premiumUntil) {
          await premium.setStoredPremiumUntil(res.premiumUntil);
          setPremiumUntil(res.premiumUntil);
        }
      } else {
        logger.warn("[IAP] Backend error:", res);

        import("react-native").then((rn) => {
          rn.Alert.alert(t("unlock.iapSyncFailed"), t("common.errorOccurred"));
        });
      }
    } catch (e) {
      logger.warn("[IAP] syncIapWithServer error:", e);
      import("react-native").then((rn) => {
        rn.Alert.alert(t("unlock.iapNetworkError"), t("common.errorOccurred"));
      });
    }
  }, []);

  useEffect(() => {
    if (!isIapAvailable || !iapModule) return () => {};
    let sub: {remove: () => void;} | null = null;
    try {
      sub = iapModule.purchaseUpdatedListener((purchase: Purchase) => {
        void (async () => {
          try {
            const p = purchase as PurchaseWithExtras;



            if (p.expirationDateIOS) {
              const ts = typeof p.expirationDateIOS === "number" ? p.expirationDateIOS : parseInt(p.expirationDateIOS, 10);
              const until = new Date(ts < 1e12 ? ts * 1000 : ts).toISOString();
              await premium.setStoredPremiumUntil(until);
              setPremiumUntil(until);
            }


            await syncIapWithServer(purchase);
            await refreshPremiumFromIAP();
            await load();
            await iapModule!.finishTransaction({ purchase, isConsumable: false });
          } catch {}
        })();
      });
    } catch (e) {logger.warn("[IAP] Listener error:", e);}
    return () => {try {sub?.remove();} catch {}};
  }, [load, syncIapWithServer]);

  useEffect(() => {
    if (!isIapAvailable || !iapModule) return () => {};
    let sub: {remove: () => void;} | null = null;
    try {
      sub = iapModule.purchaseErrorListener((err: {message?: string;code?: string;}) => {
        const msg = err?.message ?? "";

        if (msg.includes("cancel") || msg.includes("Cancel") || err?.code === "E_USER_CANCELLED") return;
        setError(msg || t("premiumAlerts.purchaseError"));
      });
    } catch (e) {logger.warn("[IAP] ErrorListener error:", e);}
    return () => {try {sub?.remove();} catch {}};
  }, [t]);

  const purchasePremium = useCallback(async (targetTier: "premium" | "pro" | "ultimate" = "premium", billing: "year" | "month" = "year"): Promise<{ok: boolean;error?: string;}> => {
    if (!isIapAvailable || !iapModule) {
      const msg = t("premiumAlerts.iapOnlyNative");
      setError(msg);
      return { ok: false, error: msg };
    }
    let sku = PREMIUM_YEARLY_PRODUCT_ID;
    if (targetTier === "premium") sku = billing === "month" ? PREMIUM_MONTHLY_PRODUCT_ID : PREMIUM_YEARLY_PRODUCT_ID;else
    if (targetTier === "pro") sku = billing === "month" ? PRO_MONTHLY_PRODUCT_ID : PRO_YEARLY_PRODUCT_ID;else
    if (targetTier === "ultimate") sku = billing === "month" ? ULTIMATE_MONTHLY_PRODUCT_ID : ULTIMATE_YEARLY_PRODUCT_ID;
    setError(null);
    try {


      const result = await iapModule.requestPurchase({ request: { apple: { sku } }, type: "subs" });

      if (!result) {

        return { ok: false };
      }



      const p = result as PurchaseWithExtras;


      if (p.expirationDateIOS) {
        const ts = typeof p.expirationDateIOS === "number" ? p.expirationDateIOS : parseInt(p.expirationDateIOS, 10);
        const until = new Date(ts < 1e12 ? ts * 1000 : ts).toISOString();
        await premium.setStoredPremiumUntil(until);
        setPremiumUntil(until);
      }


      await syncIapWithServer(result as PurchaseWithExtras);


      try {
        await iapModule.finishTransaction({ purchase: result as PurchaseWithExtras, isConsumable: false });
      } catch {}


      await refreshPremiumFromIAP();
      await load();

      return { ok: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);

      if (msg.includes("cancel") || msg.includes("Cancel")) return { ok: false };
      setError(msg);
      return { ok: false, error: msg };
    }
  }, [t, syncIapWithServer, load]);

  const activateLicenseKey = useCallback(
    async (key: string): Promise<{ok: boolean;error?: string;}> => {
      if (!key.trim()) return { ok: false, error: t("premiumAlerts.licenseEmpty") };
      if (!PREMIUM_API_URL) return { ok: false, error: t("premiumAlerts.licenseApiUnavailable") };

      setError(null);
      try {
        const deviceId = await premium.getStoredDeviceId();
        const res = await activateLicense(PREMIUM_API_URL, key.trim(), deviceId, "ios", "iOS App", userId ?? undefined);

        if (!res.ok) return { ok: false, error: res.error || t("premiumAlerts.licenseInvalid") };

        await premium.setStoredLicenseKey(key.trim());
        setLicenseKeyState(key.trim());
        if (res.premiumUntil) await premium.setStoredPremiumUntil(res.premiumUntil);

        await load();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    [load, t, userId]
  );

  const removeDevice = useCallback(async (devId: string) => {
    const storedKey = await premium.getStoredLicenseKey();
    if (!storedKey || !PREMIUM_API_URL) return { ok: false, error: t("unlock.noLicenseLinked") };
    const res = await removeDeviceApi(PREMIUM_API_URL, storedKey, devId);
    if (res.ok) {
      setDevices((prev) => prev.filter((d) => d.deviceId !== devId));


      const currentDeviceId = await premium.getStoredDeviceId();
      if (devId === currentDeviceId) {

        await premium.setStoredPremiumUntil("");
        setPremiumUntil(null);

      }
    }
    return res;
  }, []);

  const doRestorePurchases = useCallback(async (): Promise<{ok: boolean;error?: string;}> => {
    if (!isIapAvailable || !iapModule) {
      const msg = t("premiumAlerts.iapOnlyNative");
      setError(msg);
      return { ok: false, error: msg };
    }
    setError(null);
    try {


      const available = await iapModule.getAvailablePurchases();
      if (available && available.length > 0) {

        for (const p of available) {
          await syncIapWithServer(p);
        }
      }


      const until = await refreshPremiumFromIAP();
      await load();
      return until ? { ok: true } : { ok: false, error: t("premiumAlerts.noRestore") };
    } catch (e) {


      const currentUntil = await premium.getStoredPremiumUntil();
      if (premium.isPremiumUntilValid(currentUntil)) {
        await load();
        return { ok: true };
      }

      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      return { ok: false, error: msg };
    }
  }, [load, t, syncIapWithServer]);

  const value: PremiumContextValue = {
    isPremium,
    tier: isPremium ? tier === "free" ? "premium" : tier : "free",
    premiumUntil,
    loading,
    yearlyProduct,
    monthlyProduct,
    allProducts,
    licenseKey,
    devices,
    error,
    purchasePremium,
    restorePurchases: doRestorePurchases,
    activateLicenseKey,
    removeDevice,
    refresh: load
  };

  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>;
}