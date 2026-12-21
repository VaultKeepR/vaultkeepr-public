import type { Locale } from "@/context/LocaleContext";

/**
 * Copy for the redesign kit that has no key in @vaultkeepr/i18n.
 *
 * packages/i18n is fuera of scope for this change (apps/web only), so the
 * labels the fixed design adds — the four footer group headings and the
 * "Works with" platform tags — live here, in both locales, instead of being
 * hardcoded English strings in components. Every existing string still comes
 * from t(): this file only carries the new structural labels.
 */
export const siteCopy = {
  en: {
    footerProduct: "Product",
    footerResources: "Resources",
    footerCompany: "Company",
    footerOpenSource: "Open source",
    worksWith: "Works with",
    platforms: [
      ["Chrome", "browser extension"],
      ["iOS", "Face ID"],
      ["Android", "biometrics"],
      ["CLI", "npm package"],
      ["Agents", "mandated secrets"],
      ["Node", "self-hosted IPFS"],
      ["MCP", "npm package"],
    ],
  },
  fr: {
    footerProduct: "Produit",
    footerResources: "Ressources",
    footerCompany: "Entreprise",
    footerOpenSource: "Open source",
    worksWith: "Compatible avec",
    platforms: [
      ["Chrome", "extension de navigateur"],
      ["iOS", "Face ID"],
      ["Android", "biométrie"],
      ["CLI", "paquet npm"],
      ["Agents", "secrets sous mandat"],
      ["Node", "IPFS auto-hébergé"],
      ["MCP", "paquet npm"],
    ],
  },
} as const satisfies Record<Locale, unknown>;