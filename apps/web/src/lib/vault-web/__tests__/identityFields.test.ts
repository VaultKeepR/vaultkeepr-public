import { describe, expect, it } from "vitest";
import {
  cardRows,
  identityRows,
  IDENTITY_FIELD_KEYS,
  maskCardNumber,
  maskedCardValue
} from "../../../app/vault/screens/identityFields";
import type { VaultEntry } from "@vaultkeepr/core";

function entry(partial: Partial<VaultEntry> = {}): VaultEntry {
  return { id: "test-entry", url: "", username: "user", password: "", ...partial };
}

function extensionIdentity(partial: Partial<VaultEntry> = {}): VaultEntry {
  return entry({
    username: "Jane Doe",
    password: "",
    notes: JSON.stringify({
      firstName: "Jane",
      lastName: "Doe",
      civility: "",
      email: "jane.doe@example.com",
      phone: "+33 6 12 34 56 78",
      birthDate: "01/01/1990",
      address: "12 rue des Lilas",
      postalCode: "75001",
      city: "Paris",
      country: "France"
    }),
    ...partial
  });
}

describe("IDENTITY_FIELD_KEYS", () => {
  it("matches the extension identity display order", () => {
    expect(IDENTITY_FIELD_KEYS).toEqual([
      "civility",
      "firstName",
      "lastName",
      "email",
      "phone",
      "birthDate",
      "address",
      "postalCode",
      "city",
      "country"
    ]);
  });
});

describe("identityRows", () => {
  it("maps extension notes JSON fields in display order with sensitive flags", () => {
    const rows = identityRows(extensionIdentity({}));
    expect(rows.map((r) => r.key)).toEqual([
      "firstName",
      "lastName",
      "email",
      "phone",
      "birthDate",
      "address",
      "postalCode",
      "city",
      "country"
    ]);
    expect(rows.find((r) => r.key === "firstName")).toEqual({ key: "firstName", value: "Jane" });
    expect(rows.find((r) => r.key === "email")!.sensitive).toBe(true);
    expect(rows.find((r) => r.key === "phone")!.sensitive).toBe(true);
    expect(rows.find((r) => r.key === "birthDate")!.sensitive).toBe(true);
    expect(rows.find((r) => r.key === "address")!.sensitive).toBe(true);
    expect(rows.find((r) => r.key === "postalCode")!.sensitive).toBe(true);
    expect(rows.find((r) => r.key === "city")!.sensitive).toBe(true);
    expect(rows.find((r) => r.key === "country")!.sensitive).toBeUndefined();
    expect(rows.find((r) => r.key === "firstName")!.sensitive).toBeUndefined();
  });

  it("drops empty values including whitespace-only ones", () => {
    const rows = identityRows(
      extensionIdentity({ notes: JSON.stringify({ firstName: "  ", lastName: "Doe", email: "jane@example.com" }) })
    );
    expect(rows.map((r) => r.key)).toEqual(["lastName", "email"]);
  });

  it("reads customFields when notes carry no identity JSON", () => {
    const rows = identityRows(
      entry({
        customFields: [
          { name: "firstName", value: "Jane", type: "text" },
          { name: "email", value: "jane@example.com", type: "text" },
          { name: "cvv", value: "123", type: "hidden" }
        ]
      })
    );
    expect(rows.map((r) => r.key)).toEqual(["firstName", "email"]);
    expect(rows[0]!.value).toBe("Jane");
    expect(rows[1]!.sensitive).toBe(true);
  });

  it("prefers customFields values over notes for the same key", () => {
    const rows = identityRows(
      extensionIdentity({
        customFields: [{ name: "phone", value: "+33 6 99 99 99 99", type: "text" }]
      })
    );
    expect(rows.find((r) => r.key === "phone")!.value).toBe("+33 6 99 99 99 99");
  });

  it("ignores non-identity and non-string note values", () => {
    const rows = identityRows(
      extensionIdentity({
        notes: JSON.stringify({
          firstName: "Jane",
          company: "Acme",
          state: "IDF",
          nested: { deep: "value" },
          count: 3
        })
      })
    );
    expect(rows.map((r) => r.key)).toEqual(["firstName"]);
  });

  it("returns an empty list for invalid notes JSON", () => {
    expect(identityRows(extensionIdentity({ notes: "not-json{" }))).toEqual([]);
  });
});

describe("maskCardNumber", () => {
  it("keeps only the last 4 digits visible", () => {
    expect(maskCardNumber("4242424242424242")).toBe("**** 4242");
  });

  it("strips non-digit characters before masking", () => {
    expect(maskCardNumber("4242 4242 4242 4242")).toBe("**** 4242");
  });

  it("falls back to a bare mask without digits", () => {
    expect(maskCardNumber("")).toBe("****");
    expect(maskCardNumber("abc")).toBe("****");
  });
});

describe("cardRows", () => {
  it("maps extension card entries with number masked and cvv sensitive", () => {
    const rows = cardRows(
      entry({
        username: "Visa •••• 4242",
        password: "4242424242424242",
        notes: JSON.stringify({
          brand: "visa",
          last4: "4242",
          expiry: "12/27",
          cvv: "123",
          cardholderName: "Jane Doe",
          cardTitle: "Perso"
        })
      })
    );
    expect(rows.map((r) => r.key)).toEqual(["number", "expiry", "cardholderName", "cvv"]);
    expect(rows[0]).toEqual({ key: "number", value: "4242424242424242", masked: true });
    expect(rows[1]).toEqual({ key: "expiry", value: "12/27" });
    expect(rows[2]).toEqual({ key: "cardholderName", value: "Jane Doe" });
    expect(rows[3]).toEqual({ key: "cvv", value: "123", masked: true });
  });

  it("drops empty expiry and cardholder and keeps number and cvv rows only when present", () => {
    const rows = cardRows(entry({ password: "4242424242424242", notes: JSON.stringify({ last4: "4242" }) }));
    expect(rows.map((r) => r.key)).toEqual(["number"]);
  });

  it("reads the number from customFields when password is empty", () => {
    const rows = cardRows(
      entry({
        customFields: [
          { name: "number", value: "4242424242424242", type: "text" },
          { name: "cvv", value: "456", type: "hidden" }
        ]
      })
    );
    expect(rows.map((r) => r.key)).toEqual(["number", "cvv"]);
    expect(rows[0]!.value).toBe("4242424242424242");
  });

  it("prefers customFields values over notes for card data", () => {
    const rows = cardRows(
      entry({
        password: "4242424242424242",
        notes: JSON.stringify({ cvv: "123", expiry: "12/27" }),
        customFields: [{ name: "cvv", value: "987", type: "hidden" }]
      })
    );
    expect(rows.find((r) => r.key === "cvv")!.value).toBe("987");
    expect(rows.find((r) => r.key === "expiry")!.value).toBe("12/27");
  });

  it("returns an empty list for a card without number data", () => {
    expect(cardRows(entry({}))).toEqual([]);
  });
});

describe("maskedCardValue", () => {
  it("masks the number with last 4 visible", () => {
    expect(maskedCardValue("number", "4242424242424242")).toBe("**** 4242");
  });

  it("fully masks the cvv", () => {
    expect(maskedCardValue("cvv", "123")).toBe("***");
  });

  it("leaves non-masked keys untouched", () => {
    expect(maskedCardValue("expiry", "12/27")).toBe("12/27");
  });
});
