import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { t as tRaw, type Locale } from "@vaultkeepr/i18n";
import { fr as frMessages } from "@vaultkeepr/i18n";
import { registerMessages } from "@vaultkeepr/i18n";

registerMessages("fr", frMessages);
import { setVaultStorageLocale } from "../storage/vaultStorage";

const STORAGE_KEY = "vaultkeeper_locale";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: {children: ReactNode;}) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored === "en" || stored === "fr") setLocaleState(stored);
    });
  }, []);


  useEffect(() => {
    setVaultStorageLocale({
      unlockTitle: tRaw(locale, "unlock.biometricPromptTitle"),
      syncTitle: tRaw(locale, "unlock.biometricSyncPromptTitle"),
      cancel: tRaw(locale, "common.cancel"),
      noVaultStored: tRaw(locale, "unlock.noVaultStored"),
      invalidVaultFormat: tRaw(locale, "unlock.invalidVaultFormat"),
      noCachedKey: tRaw(locale, "unlock.noCachedKey")
    });
  }, [locale]);

  const setLocale = useCallback(async (newLocale: Locale) => {
    setLocaleState(newLocale);
    await AsyncStorage.setItem(STORAGE_KEY, newLocale);
  }, []);

  const t = useCallback(
    (key: string) => tRaw(locale, key),
    [locale]
  );

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LocaleContext.Provider>);

}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
}

export type { Locale };