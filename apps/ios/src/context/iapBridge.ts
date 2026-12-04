







import type { Purchase } from "expo-iap";

import { logger } from "@vaultkeepr/logger";
type IapBridge = {
  initConnection: () => Promise<boolean>;
  endConnection: () => Promise<void>;
  fetchProducts: (opts: {skus: string[];type: string;}) => Promise<any[]>;
  getAvailablePurchases: () => Promise<any[]>;
  getActiveSubscriptions: (skus: string[]) => Promise<any[]>;
  requestPurchase: (opts: {request: {apple: {sku: string;};};type: string;}) => Promise<any>;
  getPendingTransactionsIOS: () => Promise<any[]>;
  clearTransactionIOS: () => Promise<boolean>;
  finishTransaction: (opts: {purchase: Purchase;isConsumable: boolean;}) => Promise<void>;
  restorePurchases: () => Promise<void>;
  purchaseUpdatedListener: (cb: (purchase: Purchase) => void) => {remove: () => void;};
  purchaseErrorListener: (cb: (err: {message?: string;}) => void) => {remove: () => void;};
};

let _iap: IapBridge | null = null;

try {
  const mod = require("expo-iap");



  const resolve = (key: string) => {
    if (typeof mod[key] === "function") return mod[key];
    if (mod.default && typeof mod.default[key] === "function") return mod.default[key];
    return null;
  };

  const initConnection = resolve("initConnection");
  const requestPurchase = resolve("requestPurchase");
  const purchaseUpdatedListener = resolve("purchaseUpdatedListener");


  if (initConnection && requestPurchase && purchaseUpdatedListener) {
    _iap = {
      initConnection,
      endConnection: resolve("endConnection") ?? (() => Promise.resolve()),
      fetchProducts: resolve("fetchProducts") ?? (() => Promise.resolve([])),
      getAvailablePurchases: resolve("getAvailablePurchases") ?? (() => Promise.resolve([])),
      getActiveSubscriptions: resolve("getActiveSubscriptions") ?? (() => Promise.resolve([])),
      requestPurchase,
      getPendingTransactionsIOS: resolve("getPendingTransactionsIOS") ?? (() => Promise.resolve([])),
      clearTransactionIOS: resolve("clearTransactionIOS") ?? (() => Promise.resolve(true)),
      finishTransaction: resolve("finishTransaction") ?? (() => Promise.resolve()),
      restorePurchases: resolve("restorePurchases") ?? (() => Promise.resolve()),
      purchaseUpdatedListener,
      purchaseErrorListener: resolve("purchaseErrorListener") ?? (() => ({ remove: () => {} }))
    };
  } else {
    logger.warn("[iapBridge] expo-iap loaded but critical functions missing:", {
      initConnection: !!initConnection,
      requestPurchase: !!requestPurchase,
      purchaseUpdatedListener: !!purchaseUpdatedListener
    });
  }
} catch (e) {
  logger.warn("[iapBridge] expo-iap not available:", e);
  _iap = null;
}

export const isIapAvailable = _iap !== null;
export const iapModule = _iap;