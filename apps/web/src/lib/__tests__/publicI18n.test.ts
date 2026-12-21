import { describe, expect, it } from "vitest";
import { en, fr, registerMessages, t as legacyTranslate, type Locale } from "@vaultkeepr/i18n";
import { pickPublicMessages, PUBLIC_MESSAGE_NAMESPACES, translatePublic } from "../publicI18n";

const messages = Object.freeze({
  en: pickPublicMessages(en),
  fr: pickPublicMessages(fr)
});

describe("render-local public translation resolution", () => {
  it.each(["en", "fr"] as Locale[])("preserves every %s marketing string and the existing interpolation format", (locale) => {
    const source = locale === "fr" ? fr : en;
    registerMessages(locale, source);
    const params = { count: 18, name: "$& $$ {name}", year: 2026, amount: "2.49", currency: "EUR" };
    for (const namespace of PUBLIC_MESSAGE_NAMESPACES) {
      for (const key of Object.keys(source[namespace])) {
        const path = `${namespace}.${key}`;
        expect(translatePublic(locale, messages, path, params), path)
          .toBe(legacyTranslate(locale, path, params));
      }
    }
  });

  it("keeps missing-key behavior render-local; the layout merge provides the English fallback", () => {
    const partial = JSON.parse(JSON.stringify(messages));
    Reflect.deleteProperty(partial.fr.landing, "heroSubtitle");
    registerMessages("fr", fr);
    // Resolution never consults a mutable registry: an absent key returns itself.
    expect(translatePublic("fr", partial, "landing.heroSubtitle")).toBe("landing.heroSubtitle");
    expect(translatePublic("fr", partial, "landing.unknownMessage")).toBe("landing.unknownMessage");
    expect(translatePublic("fr", partial, "unknownNamespace.title")).toBe("unknownNamespace.title");
    expect(translatePublic("fr", partial, "landing")).toBe("landing");
    expect(translatePublic("en", undefined, "downloadPage.title")).toBe("downloadPage.title");
    // The English fallback is the layout's pickPublicMessages(fr, en) merge.
    const frWithoutHero = JSON.parse(JSON.stringify(fr)) as typeof fr;
    Reflect.deleteProperty(frWithoutHero.landing, "heroSubtitle");
    const merged = pickPublicMessages(frWithoutHero, en);
    expect(translatePublic("fr", { fr: merged }, "landing.heroSubtitle")).toBe(en.landing.heroSubtitle);
  });

  it("preserves literal dollar replacements, numbers, braces, HTML and empty strings", () => {
    const custom = JSON.parse(JSON.stringify(messages));
    custom.fr.landing.heroSubtitle = "{{count}} / {count} / {{name}} / {name}";
    const params = { count: 0, name: "$& $$ <tag> & 'é'" };
    const expected = "0 / 0 / $& $$ <tag> & 'é' / $& $$ <tag> & 'é'";
    expect(translatePublic("fr", custom, "landing.heroSubtitle", params)).toBe(expected);
    expect(translatePublic("fr", messages, "landing.shopBanner")).toBe(fr.landing.shopBanner);
    custom.fr.landing.heroSubtitle = "";
    expect(translatePublic("fr", custom, "landing.heroSubtitle")).toBe("");
  });

  it("ignores opposite-language global registrations for both locales", () => {
    registerMessages("fr", en);
    registerMessages("en", fr);
    expect(translatePublic("fr", messages, "downloadPage.title")).toBe(fr.downloadPage.title);
    // With no render-local messages there is no registry to fall back to.
    expect(translatePublic("en", undefined, "downloadPage.title")).toBe("downloadPage.title");
  });

  it("freezes copied public dictionaries without freezing or mutating the full vault dictionary", () => {
    const selected = pickPublicMessages(fr);
    expect(Object.keys(selected)).toEqual([...PUBLIC_MESSAGE_NAMESPACES]);
    expect(Object.isFrozen(selected)).toBe(true);
    for (const namespace of PUBLIC_MESSAGE_NAMESPACES) {
      expect(Object.isFrozen(selected[namespace])).toBe(true);
      expect(selected[namespace]).not.toBe(fr[namespace]);
    }
    expect(Reflect.set(selected.landing!, "heroSubtitle", "changed")).toBe(false);
    expect(selected.landing?.heroSubtitle).toBe(fr.landing.heroSubtitle);
    expect(Object.isFrozen(fr)).toBe(false);
    expect(Object.isFrozen(fr.settings)).toBe(false);
    expect("settings" in selected).toBe(false);
    expect("common" in selected).toBe(false);
  });
});
