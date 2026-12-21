// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import React, { act } from "react";
import { renderToString } from "react-dom/server";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { en, fr } from "@vaultkeepr/i18n";
import { LocaleProvider, useLocale } from "../LocaleContext";
import { pickPublicMessages } from "@/lib/publicI18n";
import { HeroSection } from "@/components/landing/HeroSection";
import { VaultLocaleProvider, VaultLocaleToggle, useVaultLocale } from "@/app/vault/i18n";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// Mirrors the root layout: French pages carry both locales so the language
// switch works without importing the English dictionary client-side.
const initialMessages = JSON.parse(JSON.stringify({
  en: pickPublicMessages(en),
  fr: pickPublicMessages(fr, en)
}));
const roots: Root[] = [];

function PublicProbe() {
  const { locale, setLocale, t } = useLocale();
  return React.createElement("section", null,
    React.createElement("output", { "data-testid": "public-locale" }, locale),
    React.createElement("h1", null, t("downloadPage.title")),
    React.createElement("p", null, t("landing.compareSeeAll", { count: 18 })),
    React.createElement("button", { "data-testid": "public-en", onClick: () => setLocale("en") }, "EN"),
    React.createElement("button", { "data-testid": "public-fr", onClick: () => setLocale("fr") }, "FR"));
}

function VaultProbe() {
  const { locale, t } = useVaultLocale();
  return React.createElement("section", { "data-testid": "vault-copy" },
    React.createElement("output", { "data-testid": "vault-locale" }, locale),
    React.createElement("h2", null, t("settingsTitle")),
    React.createElement(VaultLocaleToggle));
}

function container() {
  const element = document.createElement("div");
  document.body.appendChild(element);
  return element;
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/fr/download");
  document.documentElement.lang = "en";
});

afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount());
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("public i18n hydration and language preferences", () => {
  it("hydrates the real French hero without a DOM dictionary or recoverable mismatch", async () => {
    window.localStorage.setItem("vaultkeeper_locale", "en");
    const tree = React.createElement(LocaleProvider, {
      initialLocale: "fr", initialMessages, children: React.createElement(HeroSection)
    });
    const element = container();
    element.innerHTML = renderToString(tree);
    const before = element.querySelector("h1")?.textContent;
    expect(before).toBe(`${fr.landing.heroH1Prefix} ${fr.landing.heroH1Main}`);
    expect(document.getElementById("vk-i18n-fr")).toBeNull();
    const errors: unknown[] = [];
    await act(async () => {
      roots.push(hydrateRoot(element, tree, { onRecoverableError: (error) => errors.push(error) }));
    });
    expect(element.querySelector("h1")?.textContent).toBe(before);
    expect(element.querySelector("#hero")?.textContent).toContain(fr.landing.heroSubtitle);
    expect(document.documentElement.lang).toBe("fr");
    expect(errors).toEqual([]);
  });

  it("switches FR to EN and back while preserving strings, interpolation, storage and html lang", async () => {
    const element = container();
    const root = createRoot(element);
    roots.push(root);
    await act(async () => root.render(React.createElement(LocaleProvider, {
      initialLocale: "fr", initialMessages, children: React.createElement(PublicProbe)
    })));
    expect(element.querySelector("h1")?.textContent).toBe(fr.downloadPage.title);
    await act(async () => element.querySelector<HTMLButtonElement>('[data-testid="public-en"]')!.click());
    expect(element.querySelector("h1")?.textContent).toBe(en.downloadPage.title);
    expect(element.querySelector("p")?.textContent).toBe(en.landing.compareSeeAll.replace("{{count}}", "18"));
    expect(window.localStorage.getItem("vaultkeeper_locale")).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    await act(async () => element.querySelector<HTMLButtonElement>('[data-testid="public-fr"]')!.click());
    expect(element.querySelector("h1")?.textContent).toBe(fr.downloadPage.title);
    expect(element.querySelector("p")?.textContent).toBe(fr.landing.compareSeeAll.replace("{{count}}", "18"));
    expect(window.localStorage.getItem("vaultkeeper_locale")).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
  });

  it("keeps the URL language on an English page even when a stale public preference is stored", async () => {
    window.history.replaceState({}, "", "/download");
    window.localStorage.setItem("vaultkeeper_locale", "fr");
    const element = container();
    const root = createRoot(element);
    roots.push(root);
    await act(async () => root.render(React.createElement(LocaleProvider, {
      initialLocale: "en", initialMessages, children: React.createElement(PublicProbe)
    })));
    expect(element.querySelector('[data-testid="public-locale"]')?.textContent).toBe("en");
    expect(element.querySelector("h1")?.textContent).toBe(en.downloadPage.title);
  });

  it("keeps the real vault dictionary and locale storage independent of the public bootstrap", async () => {
    window.history.replaceState({}, "", "/vault");
    window.localStorage.setItem("vk-vault-locale", "fr");
    window.localStorage.setItem("vaultkeeper_locale", "en");
    const element = container();
    const root = createRoot(element);
    roots.push(root);
    await act(async () => root.render(React.createElement(LocaleProvider, {
      initialLocale: "en", initialMessages,
      children: React.createElement(React.Fragment, null,
        React.createElement(PublicProbe),
        React.createElement(VaultLocaleProvider, { children: React.createElement(VaultProbe) }))
    })));
    expect(element.querySelector('[data-testid="public-locale"]')?.textContent).toBe("en");
    expect(element.querySelector('[data-testid="vault-locale"]')?.textContent).toBe("fr");
    expect(element.querySelector("h2")?.textContent).toBe("Paramètres");
    await act(async () => element.querySelector<HTMLButtonElement>('[data-testid="public-fr"]')!.click());
    expect(element.querySelector('[data-testid="vault-locale"]')?.textContent).toBe("fr");
    expect(window.localStorage.getItem("vk-vault-locale")).toBe("fr");
    await act(async () => element.querySelector<HTMLButtonElement>('[data-testid="locale-toggle-en"]')!.click());
    expect(element.querySelector("h2")?.textContent).toBe("Settings");
    expect(element.querySelector('[data-testid="public-locale"]')?.textContent).toBe("fr");
    expect(window.localStorage.getItem("vk-vault-locale")).toBe("en");
    expect(window.localStorage.getItem("vaultkeeper_locale")).toBe("fr");
  });
});
