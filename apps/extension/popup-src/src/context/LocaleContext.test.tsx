import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LocaleProvider, useLocale } from "./LocaleContext";

afterEach(() => localStorage.removeItem("vaultkeeper_locale"));

it("translates popup messages in English and French alongside shared messages", () => {
  const { result } = renderHook(useLocale, { wrapper: LocaleProvider });

  act(() => result.current.setLocale("en"));
  expect(result.current.t("seed.phraseRequired")).toBe("The phrase is required.");
  expect(result.current.t("totp.emptyHint")).toBe("Add a TOTP secret to a credential to see it here.");
  expect(result.current.t("totp.codesForSite")).toBe("{count} code for this site");
  expect(result.current.t("totp.codesForSitePlural")).toBe("{count} codes for this site");
  expect(result.current.t("keyJoin.payloadUnverified")).toContain("no code was created");
  expect(result.current.t("common.copied")).toBe("Copied!");

  act(() => result.current.setLocale("fr"));
  expect(result.current.t("seed.phraseRequired")).toBe("La phrase est requise.");
  expect(result.current.t("totp.emptyHint")).toBe("Ajoutez un secret TOTP à un identifiant pour le voir ici.");
  expect(result.current.t("totp.codesForSite")).toBe("{count} code pour ce site");
  expect(result.current.t("totp.codesForSitePlural")).toBe("{count} codes pour ce site");
  expect(result.current.t("keyJoin.payloadUnverified")).toContain("aucun code n'a été créé");
  expect(result.current.t("common.copied")).toBe("Copié !");
});
