"use client";

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import type { Locale } from "@vaultkeepr/i18n";
import { translatePublic, type PublicLocaleMessages } from "@/lib/publicI18n";

const STORAGE_KEY = "vaultkeeper_locale";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({
  children,
  initialLocale = "en",
  initialMessages
}: {
  children: ReactNode;
  initialLocale?: Locale;
  initialMessages?: PublicLocaleMessages;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    // The URL is the source of truth: /fr renders French, everything else
    // English. A stored preference cannot change what the server shipped
    // (English pages carry en-only messages), so it must not be read here.
    if (typeof window !== "undefined") {
      const path = window.location.pathname;
      const isFr = path === "/fr" || path.startsWith("/fr/") || path.endsWith("/fr");
      setLocaleState(isFr ? "fr" : "en");
    }
  }, []);

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, newLocale);
      document.documentElement.lang = newLocale;
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translatePublic(locale, initialMessages, key, params),
    [locale, initialMessages]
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