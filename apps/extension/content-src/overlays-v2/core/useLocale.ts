






















import { logger } from "@vaultkeepr/logger";
import { useCallback, useEffect, useState } from "react";
import { t as tRaw, type Locale } from "@vaultkeepr/i18n";
import { fr as frMessages } from "@vaultkeepr/i18n";
import { registerMessages } from "@vaultkeepr/i18n";

registerMessages("fr", frMessages);

const STORAGE_KEY = "vaultkeeper_locale";

function readBootstrap(): Locale {
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === "en" || v === "fr") return v;
    }
  } catch {

  }



  try {
    const lang = (navigator.language || "").toLowerCase();
    if (lang.startsWith("fr")) return "fr";
  } catch {

  }
  return "en";
}

function persistMirror(locale: Locale): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, locale);
    }
  } catch {

  }
}







function isExtensionContextAlive(): boolean {
  try {
    return (
      typeof chrome !== "undefined" &&
      !!chrome &&
      typeof chrome.runtime !== "undefined" &&
      !!chrome.runtime &&
      typeof chrome.runtime.id !== "undefined" &&
      !!chrome.runtime.id);

  } catch {
    return false;
  }
}

export interface UseLocaleApi {
  locale: Locale;
  isFr: boolean;

  t: (key: string, params?: Record<string, string | number>) => string;
  setLocale: (next: Locale) => void;
}

export function useLocale(): UseLocaleApi {
  const [locale, setLocaleState] = useState<Locale>(readBootstrap);

  useEffect(() => {
    if (!isExtensionContextAlive() || !chrome.storage?.local) return;
    try {
      chrome.storage.local.get(STORAGE_KEY, (res) => {






        try {
          const stored = res?.[STORAGE_KEY];
          if (stored === "en" || stored === "fr") {
            setLocaleState(stored);
            persistMirror(stored);
          } else {



            const mirror = readBootstrap();
            if (mirror !== "en") {
              chrome.storage.local.set({ [STORAGE_KEY]: mirror });
            }
          }
        } catch (err) {
          logger.warn("[VK] useLocale: chrome.storage callback failed:", err);
        }
      });
    } catch (err) {


      logger.warn("[VK] useLocale: chrome.storage.local.get threw:", err);
    }
  }, []);

  useEffect(() => {
    if (!isExtensionContextAlive() || !chrome.storage?.onChanged) return;
    let listener:
    ((
    changes: Record<string, chrome.storage.StorageChange>,
    area: string)
    => void) |
    null = null;
    try {
      listener = (changes, area) => {
        try {
          if (area !== "local" || !changes[STORAGE_KEY]) return;
          const nv = changes[STORAGE_KEY].newValue;
          if (nv === "en" || nv === "fr") {
            setLocaleState(nv);
            persistMirror(nv);
          }
        } catch (err) {
          logger.warn("[VK] useLocale: onChanged handler failed:", err);
        }
      };
      chrome.storage.onChanged.addListener(listener);
    } catch (err) {
      logger.warn("[VK] useLocale: addListener threw:", err);
      return;
    }
    return () => {



      if (listener && isExtensionContextAlive()) {
        try {
          chrome.storage.onChanged.removeListener(listener);
        } catch (err) {
          logger.warn(
            "[VK] useLocale: removeListener threw (ignored):",
            err
          );
        }
      }
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    persistMirror(next);
    if (isExtensionContextAlive() && chrome.storage?.local) {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: next });
      } catch (err) {
        logger.warn("[VK] useLocale: chrome.storage.local.set threw:", err);
      }
    }
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
    tRaw(locale, key, params),
    [locale]
  );

  return { locale, isFr: locale === "fr", t, setLocale };
}