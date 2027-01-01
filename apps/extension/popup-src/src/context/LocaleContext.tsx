import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { t as tRaw, type Locale } from "@vaultkeepr/i18n";
import { fr as frMessages } from "@vaultkeepr/i18n";
import { registerMessages } from "@vaultkeepr/i18n";

registerMessages("fr", frMessages);

const STORAGE_KEY = "vaultkeeper_locale";

const popupMessages = new Map<string, Record<Locale, string>>([
  ["seed.phraseRequired", {
    en: "The phrase is required.",
    fr: "La phrase est requise."
  }],
  ["totp.emptyHint", {
    en: "Add a TOTP secret to a credential to see it here.",
    fr: "Ajoutez un secret TOTP à un identifiant pour le voir ici."
  }],
  ["totp.codesForSite", {
    en: "{count} code for this site",
    fr: "{count} code pour ce site"
  }],
  ["totp.codesForSitePlural", {
    en: "{count} codes for this site",
    fr: "{count} codes pour ce site"
  }],
  ["keyJoin.payloadUnverified", {
    en: "The synced vault could not be verified with this account key, so no code was created. Run Sync now again; if it still fails, export a backup before changing anything.",
    fr: "Le coffre synchronisé n'a pas pu être vérifié avec la clé de ce compte : aucun code n'a été créé. Relancez Synchroniser maintenant ; si l'échec persiste, exportez une sauvegarde avant toute modification."
  }],
  ["settings.exactHostMatch", {
    en: "Match exact host only",
    fr: "Correspondance exacte de l'hôte uniquement"
  }],
  ["settings.exactHostMatchDesc", {
    en: "Suggest and fill credentials only on the exact saved host (a leading www. is ignored) instead of every subdomain sharing the same registrable domain. Off by default.",
    fr: "Proposer et remplir les identifiants uniquement sur l'hôte exact enregistré (le préfixe www. est ignoré) au lieu de tous les sous-domaines partageant le même domaine enregistrable. Désactivé par défaut."
  }]
]);

function readLocaleBootstrap(): Locale {
  try {
    if (typeof localStorage !== "undefined") {
      const s = localStorage.getItem(STORAGE_KEY);
      if (s === "en" || s === "fr") return s;
    }
  } catch {}


  try {
    const lang = (navigator.language || "").toLowerCase();
    if (lang.startsWith("fr")) return "fr";
  } catch {}
  return "en";
}

function persistLocaleMirror(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {}
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: {children: ReactNode;}) {
  const [locale, setLocaleState] = useState<Locale>(readLocaleBootstrap);

  useEffect(() => {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get(STORAGE_KEY, (r) => {
        const stored = r?.[STORAGE_KEY];
        if (stored === "en" || stored === "fr") {
          setLocaleState(stored);
          persistLocaleMirror(stored);
        } else {




          const mirror = readLocaleBootstrap();
          if (mirror !== "en") {
            chrome.storage.local.set({ [STORAGE_KEY]: mirror });
          }
        }
      });
    }
  }, []);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;
    const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string) =>
    {
      if (areaName !== "local" || !changes[STORAGE_KEY]) return;
      const nv = changes[STORAGE_KEY].newValue;
      if (nv === "en" || nv === "fr") {
        setLocaleState(nv);
        persistLocaleMirror(nv);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    persistLocaleMirror(newLocale);
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ [STORAGE_KEY]: newLocale });
    }
  }, []);

  const t = useCallback(
    (key: string) => popupMessages.get(key)?.[locale] ?? tRaw(locale, key),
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
