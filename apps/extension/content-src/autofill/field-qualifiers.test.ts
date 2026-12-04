


import { describe, it, expect } from "vitest";

describe("field-qualifiers (P1-4)", () => {
  describe("WHATWG_QUALIFIERS table", () => {
    it("covers all standard identity tokens", async () => {
      const { lookupWhatwgToken } = await import(
        "../../content-src/autofill/field-qualifiers"
      );
      expect(lookupWhatwgToken("given-name")?.type).toBe("identity-firstName");
      expect(lookupWhatwgToken("family-name")?.type).toBe("identity-lastName");
      expect(lookupWhatwgToken("email")?.type).toBe("email");
      expect(lookupWhatwgToken("tel")?.type).toBe("identity-phone");
      expect(lookupWhatwgToken("street-address")?.type).toBe("identity-address");
      expect(lookupWhatwgToken("postal-code")?.type).toBe("identity-zip");
      expect(lookupWhatwgToken("address-level1")?.type).toBe("identity-state");
      expect(lookupWhatwgToken("country-name")?.type).toBe("identity-country");
      expect(lookupWhatwgToken("organization")?.type).toBe("identity-company");
      expect(lookupWhatwgToken("bday")?.type).toBe("identity-birthDate");
      expect(lookupWhatwgToken("honorific-prefix")?.type).toBe("identity-title");
    });

    it("covers all standard card tokens", async () => {
      const { lookupWhatwgToken } = await import(
        "../../content-src/autofill/field-qualifiers"
      );
      expect(lookupWhatwgToken("cc-number")?.type).toBe("card-number");
      expect(lookupWhatwgToken("cc-exp")?.type).toBe("card-expiry");
      expect(lookupWhatwgToken("cc-exp-month")?.type).toBe("card-expiry-month");
      expect(lookupWhatwgToken("cc-exp-year")?.type).toBe("card-expiry-year");
      expect(lookupWhatwgToken("cc-csc")?.type).toBe("card-cvv");
      expect(lookupWhatwgToken("cc-name")?.type).toBe("card-holder");
    });

    it("covers login tokens", async () => {
      const { lookupWhatwgToken } = await import(
        "../../content-src/autofill/field-qualifiers"
      );
      expect(lookupWhatwgToken("username")?.type).toBe("username");
      expect(lookupWhatwgToken("current-password")?.type).toBe("password-current");
      expect(lookupWhatwgToken("new-password")?.type).toBe("password-new");
      expect(lookupWhatwgToken("one-time-code")?.type).toBe("totp");
    });

    it("covers P1-4 missing tokens", async () => {
      const { lookupWhatwgToken } = await import(
        "../../content-src/autofill/field-qualifiers"
      );

      expect(lookupWhatwgToken("cc-type")?.type).toBe("card-type");
      expect(lookupWhatwgToken("cc-type")?.category).toBe("card");

      expect(lookupWhatwgToken("cc-given-name")?.type).toBe("card-holder");
      expect(lookupWhatwgToken("cc-family-name")?.type).toBe("card-holder");
      expect(lookupWhatwgToken("cc-additional-name")?.type).toBe("card-holder");

      expect(lookupWhatwgToken("honorific-suffix")?.type).toBe("identity-civility");

      expect(lookupWhatwgToken("address-line2")?.type).toBe("identity-address2");
      expect(lookupWhatwgToken("address-line3")?.type).toBe("identity-address3");

      expect(lookupWhatwgToken("transaction-amount")?.type).toBeNull();
      expect(lookupWhatwgToken("transaction-currency")?.type).toBeNull();
      expect(lookupWhatwgToken("transaction-amount")?.category).toBe("other");

      expect(lookupWhatwgToken("additional-name")?.type).toBe("identity-middleName");
      expect(lookupWhatwgToken("organization-title")?.type).toBe("identity-jobTitle");
      expect(lookupWhatwgToken("sex")?.type).toBe("identity-gender");
      expect(lookupWhatwgToken("honorific-prefix")?.type).toBe("identity-title");

      expect(lookupWhatwgToken("photo")).toBeNull();
      expect(lookupWhatwgToken("url")).toBeNull();
      expect(lookupWhatwgToken("language")).toBeNull();
      expect(lookupWhatwgToken("impp")?.type).toBe("identity-email");
    });

    it("returns null for modifier tokens", async () => {
      const { lookupWhatwgToken, parseAutocompleteTokens } = await import(
        "../../content-src/autofill/field-qualifiers"
      );

      expect(lookupWhatwgToken("shipping")).toBeNull();
      expect(lookupWhatwgToken("billing")).toBeNull();

      expect(parseAutocompleteTokens("section-shipping shipping given-name")).toEqual([
      "given-name"]
      );
    });

    it("parses autocomplete tokens correctly", async () => {
      const { parseAutocompleteTokens } = await import(
        "../../content-src/autofill/field-qualifiers"
      );
      expect(parseAutocompleteTokens("given-name")).toEqual(["given-name"]);
      expect(parseAutocompleteTokens("shipping given-name")).toEqual(["given-name"]);
      expect(parseAutocompleteTokens("section-billing billing street-address")).toEqual([
      "street-address"]
      );
      expect(parseAutocompleteTokens("")).toEqual([]);
    });
  });

  describe("x-autocompletetype aliases", () => {
    it("maps common x-autocompletetype tokens", async () => {
      const { lookupXAutocompletetype } = await import(
        "../../content-src/autofill/field-qualifiers"
      );
      expect(lookupXAutocompletetype("first-name")).toBe("identity-firstName");
      expect(lookupXAutocompletetype("last-name")).toBe("identity-lastName");
      expect(lookupXAutocompletetype("cc-number")).toBe("card-number");
      expect(lookupXAutocompletetype("username")).toBe("username");
    });

    it("returns null for unknown tokens", async () => {
      const { lookupXAutocompletetype } = await import(
        "../../content-src/autofill/field-qualifiers"
      );
      expect(lookupXAutocompletetype("nonexistent")).toBeNull();
    });
  });

  describe("lookupAutocompleteToken", () => {
    it("falls back from WHATWG to x-autocompletetype", async () => {
      const { lookupAutocompleteToken } = await import(
        "../../content-src/autofill/field-qualifiers"
      );

      expect(lookupAutocompleteToken("given-name")).toBe("identity-firstName");

      expect(lookupAutocompleteToken("first-name")).toBe("identity-firstName");

      expect(lookupAutocompleteToken("bogus-token")).toBeNull();
    });
  });
});