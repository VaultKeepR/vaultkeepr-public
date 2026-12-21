import { describe, expect, it } from "vitest";
import { ENTRY_GROUP_IDS, type VaultEntry } from "@vaultkeepr/core";
import {
  FORM_GROUP_IDS,
  entryFromForm,
  formFieldsForGroup,
  groupFromEntry,
  localizedFolderName,
  strengthLabelKey,
  strengthScore,
  valuesFromEntry,
  type FormCustomField
} from "../../../app/vault/screens/formHelpers";
import { IDENTITY_FIELD_KEYS } from "../../../app/vault/screens/identityFields";

function entry(partial: Partial<VaultEntry> = {}): VaultEntry {
  return { id: "test-entry", url: "", username: "user", password: "", ...partial };
}

const extensionIdentityNotes = JSON.stringify({
  firstName: "Jane",
  lastName: "Doe",
  civility: "Mme",
  email: "jane.doe@example.com",
  phone: "+33 6 12 34 56 78",
  birthDate: "01/01/1990",
  address: "12 rue des Lilas",
  postalCode: "75001",
  city: "Paris",
  country: "France"
});

describe("FORM_GROUP_IDS", () => {
  it("lists builtin form types in ENTRY_GROUP_IDS order", () => {
    expect(FORM_GROUP_IDS).toEqual([...ENTRY_GROUP_IDS]);
    expect(FORM_GROUP_IDS[0]).toBe("identifiants");
  });
});

describe("formFieldsForGroup", () => {
  it("keeps the standard identifiants layout with password field", () => {
    const fields = formFieldsForGroup("identifiants");
    expect(fields.map((f) => f.key)).toEqual(["title", "username", "password", "url", "notes"]);
    expect(fields.find((f) => f.key === "password")).toMatchObject({ type: "password", sensitive: true });
    expect(fields.find((f) => f.key === "notes")).toMatchObject({ type: "textarea" });
    expect(fields.find((f) => f.key === "url")).toMatchObject({ type: "text" });
  });

  it("uses a title and notes textarea for notes", () => {
    const fields = formFieldsForGroup("notes");
    expect(fields.map((f) => f.key)).toEqual(["title", "notes"]);
    expect(fields.find((f) => f.key === "notes")).toMatchObject({ type: "textarea" });
  });

  it("uses a sensitive seed textarea for seeds", () => {
    const fields = formFieldsForGroup("seeds");
    expect(fields.map((f) => f.key)).toEqual(["title", "seed"]);
    expect(fields.find((f) => f.key === "seed")).toMatchObject({ type: "textarea", sensitive: true });
  });

  it("mirrors the identity form fields in extension order", () => {
    const fields = formFieldsForGroup("identites");
    expect(fields.map((f) => f.key)).toEqual(IDENTITY_FIELD_KEYS);
    const civility = fields.find((f) => f.key === "civility");
    expect(civility?.type).toBe("select");
    expect(civility?.options?.map((o) => o.value)).toEqual(["", "M.", "Mme"]);
  });

  it("mirrors the card form fields with password-typed cvv", () => {
    const fields = formFieldsForGroup("cartes");
    expect(fields.map((f) => f.key)).toEqual(["cardTitle", "number", "expiry", "cvv", "cardholder"]);
    expect(fields.find((f) => f.key === "cvv")).toMatchObject({ type: "password", sensitive: true });
    expect(fields.find((f) => f.key === "number")).toMatchObject({ type: "text" });
  });

  it("falls back to identifiants fields for unknown groups", () => {
    expect(formFieldsForGroup("dossier").map((f) => f.key)).toEqual(["title", "username", "password", "url", "notes"]);
  });
});

describe("groupFromEntry", () => {
  it("prefers exact builtin customGroup", () => {
    expect(groupFromEntry(entry({ customGroup: "cartes" }))).toBe("cartes");
    expect(groupFromEntry(entry({ customGroup: "identites" }))).toBe("identites");
  });

  it("resolves builtin folders including legacy identity spellings", () => {
    expect(groupFromEntry(entry({ folder: "identites" }))).toBe("identites");
    expect(groupFromEntry(entry({ folder: "Identités" }))).toBe("identites");
    expect(groupFromEntry(entry({ folder: "identity" }))).toBe("identites");
    expect(groupFromEntry(entry({ folder: "cartes" }))).toBe("cartes");
    expect(groupFromEntry(entry({ folder: "notes" }))).toBe("notes");
    expect(groupFromEntry(entry({ folder: "seeds" }))).toBe("seeds");
  });

  it("defaults unknown or missing groups to identifiants", () => {
    expect(groupFromEntry(entry())).toBe("identifiants");
    expect(groupFromEntry(entry({ folder: "pro" }))).toBe("identifiants");
    expect(groupFromEntry(null)).toBe("identifiants");
  });
});

describe("entryFromForm identifiants", () => {
  it("maps standard fields without customGroup", () => {
    const payload = entryFromForm("identifiants", {
      title: "GitHub",
      username: "ada ",
      password: "hunter2hunter2",
      url: " https://example.com ",
      notes: "note"
    });
    expect(payload.folder).toBe("identifiants");
    expect(payload.title).toBe("GitHub");
    expect(payload.username).toBe("ada");
    expect(payload.password).toBe("hunter2hunter2");
    expect(payload.url).toBe("https://example.com");
    expect(payload.notes).toBe("note");
    expect(payload.customGroup).toBeUndefined();
  });

  it("keeps optional fields undefined when empty", () => {
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" });
    expect(payload.title).toBeUndefined();
    expect(payload.notes).toBeUndefined();
  });

  it("preserves entry-level metadata from initial", () => {
    const initial = entry({
      totpSecret: "JBSWY3DPEHPK3PXP",
      favorite: true,
      tags: ["work"],
      notesMasked: true,
      urls: [{ uri: "https://alt.example.com" }],
      customGroup: "pro"
    });
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" }, initial);
    expect(payload.totpSecret).toBe("JBSWY3DPEHPK3PXP");
    expect(payload.favorite).toBe(true);
    expect(payload.tags).toEqual(["work"]);
    expect(payload.notesMasked).toBe(true);
    expect(payload.urls).toEqual([{ uri: "https://alt.example.com" }]);
    expect(payload.customGroup).toBe("pro");
  });

  it("maps custom fields with trimmed names and preserved types", () => {
    const initial = entry({ customFields: [{ name: "pin", value: "0000", type: "hidden" }] });
    const fields: FormCustomField[] = [
      { name: " pin ", value: "4242" },
      { name: "", value: "dropped" },
      { name: "zone", value: "eu" }
    ];
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" }, initial, fields);
    expect(payload.customFields).toEqual([
      { name: "pin", value: "4242", type: "hidden" },
      { name: "zone", value: "eu", type: "text" }
    ]);
  });

  it("drops stale custom fields when switching to a structured group", () => {
    const initial = entry({ customFields: [{ name: "pin", value: "0000", type: "text" }] });
    const payload = entryFromForm("cartes", { number: "4242424242424242" }, initial);
    expect(payload.customFields).toBeUndefined();
  });

  it("keeps the carried type when renaming a hidden field", () => {
    const initial = entry({ customFields: [{ name: "API Key", value: "secret", type: "hidden" }] });
    const fields: FormCustomField[] = [{ name: "Token", value: "secret", type: "hidden" }];
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" }, initial, fields);
    expect(payload.customFields).toEqual([{ name: "Token", value: "secret", type: "hidden" }]);
  });

  it("keeps carried url and boolean types across a save", () => {
    const initial = entry({
      customFields: [
        { name: "portal", value: "https://example.com", type: "url" },
        { name: "active", value: "true", type: "boolean" }
      ]
    });
    const fields: FormCustomField[] = [
      { name: "portal", value: "https://renamed.example.com", type: "url" },
      { name: "active", value: "false", type: "boolean" }
    ];
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" }, initial, fields);
    expect(payload.customFields).toEqual([
      { name: "portal", value: "https://renamed.example.com", type: "url" },
      { name: "active", value: "false", type: "boolean" }
    ]);
  });

  it("defaults genuinely new rows to text regardless of initial types", () => {
    const initial = entry({ customFields: [{ name: "pin", value: "0000", type: "hidden" }] });
    const fields: FormCustomField[] = [
      { name: "pin", value: "1111", type: "hidden" },
      { name: "zone", value: "eu", type: "text" }
    ];
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" }, initial, fields);
    expect(payload.customFields).toEqual([
      { name: "pin", value: "1111", type: "hidden" },
      { name: "zone", value: "eu", type: "text" }
    ]);
  });
});

describe("entryFromForm identites", () => {
  it("writes the extension identityToEntry convention exactly", () => {
    const values = {
      civility: "Mme",
      firstName: "Jane",
      lastName: "Doe",
      email: "jane.doe@example.com",
      phone: "+33 6 12 34 56 78",
      birthDate: "01/01/1990",
      address: "12 rue des Lilas",
      postalCode: "75001",
      city: "Paris",
      country: "France"
    };
    const payload = entryFromForm("identites", values);
    expect(payload.folder).toBe("identites");
    expect(payload.username).toBe("Jane Doe");
    expect(payload.password).toBe("");
    expect(payload.url).toBe("");
    expect(payload.notesMasked).toBe(false);
    expect(payload.title).toBeUndefined();
    expect(payload.customGroup).toBeUndefined();
    expect(JSON.parse(payload.notes ?? "")).toEqual(JSON.parse(extensionIdentityNotes));
    expect(Object.keys(JSON.parse(payload.notes ?? ""))).toEqual([
      "firstName",
      "lastName",
      "civility",
      "email",
      "phone",
      "birthDate",
      "address",
      "postalCode",
      "city",
      "country"
    ]);
  });

  it("falls back to the extension placeholder display name", () => {
    const payload = entryFromForm("identites", { email: "x@y.z" });
    expect(payload.username).toBe("Sans nom");
  });
});

describe("entryFromForm cartes", () => {
  it("writes the extension cardToEntry convention exactly", () => {
    const payload = entryFromForm("cartes", {
      cardTitle: "Monabanq",
      number: "4242 4242 4242 4242",
      expiry: "12/28",
      cvv: "123",
      cardholder: "Jane Doe"
    });
    expect(payload.folder).toBe("cartes");
    expect(payload.password).toBe("4242424242424242");
    expect(payload.username).toBe("Monabanq");
    expect(payload.notesMasked).toBe(true);
    expect(JSON.parse(payload.notes ?? "")).toEqual({
      brand: "visa",
      last4: "4242",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "Jane Doe",
      cardTitle: "Monabanq"
    });
  });

  it("builds the extension fallback display name and null brand", () => {
    const payload = entryFromForm("cartes", { number: "1234567812341234" });
    expect(payload.username).toBe("Carte •••• 1234");
    expect(JSON.parse(payload.notes ?? "")).toMatchObject({ brand: null, last4: "1234", cardTitle: "" });
  });
});

describe("entryFromForm seeds", () => {
  it("writes phrase in password and wallet JSON in notes", () => {
    const payload = entryFromForm("seeds", { title: "Phantom", seed: "word one word two" });
    expect(payload.folder).toBe("seeds");
    expect(payload.username).toBe("");
    expect(payload.title).toBe("Phantom");
    expect(payload.password).toBe("word one word two");
    expect(payload.notesMasked).toBe(true);
    expect(JSON.parse(payload.notes ?? "")).toEqual({ walletName: "Phantom", appPassword: "" });
  });

  it("preserves the app password when editing", () => {
    const initial = entry({
      folder: "seeds",
      password: "old phrase",
      notes: JSON.stringify({ walletName: "Ledger", appPassword: "app-pass" })
    });
    const payload = entryFromForm("seeds", { title: "Ledger", seed: "new phrase" }, initial);
    expect(JSON.parse(payload.notes ?? "")).toEqual({ walletName: "Ledger", appPassword: "app-pass" });
  });
});

describe("entryFromForm notes", () => {
  it("stores the note title in username like the extension", () => {
    const payload = entryFromForm("notes", { title: "Liste", notes: "contenu" });
    expect(payload.folder).toBe("notes");
    expect(payload.username).toBe("Liste");
    expect(payload.password).toBe("");
    expect(payload.url).toBe("");
    expect(payload.notes).toBe("contenu");
    expect(payload.title).toBeUndefined();
  });

  it("preserves notesMasked from the edited entry", () => {
    const payload = entryFromForm("notes", { title: "L", notes: "c" }, entry({ notesMasked: true }));
    expect(payload.notesMasked).toBe(true);
  });
});

describe("valuesFromEntry round-trips", () => {
  it("round-trips identifiants values", () => {
    const values = { title: "GitHub", username: "ada", password: "secret", url: "https://x.y", notes: "note" };
    const payload = entryFromForm("identifiants", values);
    const parsed = valuesFromEntry("identifiants", { ...payload, id: "n" });
    expect(parsed).toEqual(values);
  });

  it("round-trips identites values from an extension-shaped entry", () => {
    const initial = entry({ folder: "identites", username: "Jane Doe", notes: extensionIdentityNotes });
    const parsed = valuesFromEntry("identites", initial);
    expect(parsed.firstName).toBe("Jane");
    expect(parsed.civility).toBe("Mme");
    const payload = entryFromForm("identites", parsed);
    expect(JSON.parse(payload.notes ?? "")).toEqual(JSON.parse(extensionIdentityNotes));
    expect(valuesFromEntry("identites", { ...payload, id: "n" })).toEqual(parsed);
  });

  it("round-trips cartes values from an extension-shaped entry", () => {
    const initial = entry({
      folder: "cartes",
      username: "Visa •••• 4242",
      password: "4242424242424242",
      notesMasked: true,
      notes: JSON.stringify({
        brand: "visa",
        last4: "4242",
        expiry: "12/28",
        cvv: "123",
        cardholderName: "Jane Doe",
        cardTitle: "Monabanq"
      })
    });
    const parsed = valuesFromEntry("cartes", initial);
    expect(parsed).toEqual({
      cardTitle: "Monabanq",
      number: "4242424242424242",
      expiry: "12/28",
      cvv: "123",
      cardholder: "Jane Doe"
    });
    expect(valuesFromEntry("cartes", { ...entryFromForm("cartes", parsed), id: "n" })).toEqual(parsed);
  });

  it("round-trips seeds and notes values", () => {
    const seedValues = { title: "Phantom", seed: "word one word two" };
    const seedEntry = { ...entryFromForm("seeds", seedValues), id: "n" };
    expect(valuesFromEntry("seeds", seedEntry)).toEqual(seedValues);
    const noteValues = { title: "Liste", notes: "contenu" };
    const noteEntry = { ...entryFromForm("notes", noteValues), id: "n" };
    expect(valuesFromEntry("notes", noteEntry)).toEqual(noteValues);
  });
});

describe("strengthScore", () => {
  it("scores empty passwords at zero", () => {
    expect(strengthScore("")).toBe(0);
  });

  it("penalizes common and weak passwords", () => {
    expect(strengthScore("password")).toBeLessThanOrEqual(1);
    expect(strengthScore("aaaaaaaa")).toBeLessThanOrEqual(1);
  });

  it("rewards length and class coverage", () => {
    expect(strengthScore("hunter2hunter2")).toBe(3);
    expect(strengthScore("T3$kz9wQm2vXpL8r#5dF")).toBe(4);
  });

  it("stays within the 0-4 range", () => {
    for (const candidate of ["a", "abcdefgh", "Abcdef123456", "xK9#mQ2$vL8pZ5&nW3rT"]) {
      const score = strengthScore(candidate);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(4);
    }
  });
});

describe("strengthLabelKey", () => {
  it("maps scores to increasing labels", () => {
    expect(strengthLabelKey(0)).toBe("strengthWeak");
    expect(strengthLabelKey(1)).toBe("strengthWeak");
    expect(strengthLabelKey(2)).toBe("strengthFair");
    expect(strengthLabelKey(3)).toBe("strengthGood");
    expect(strengthLabelKey(4)).toBe("strengthStrong");
  });
});

describe("localizedFolderName", () => {
  const en = (key: string): string => {
    const dict: Record<string, string> = {
      groupIdentifiers: "Credentials",
      groupCards: "Cards",
      groupNotes: "Notes",
      groupIdentities: "Identities",
      groupSeeds: "Crypto Seeds",
      groupPasskeys: "Passkeys"
    };
    return dict[key] ?? `?${key}`;
  };

  it("translates builtin group ids and builtin folder ids", () => {
    expect(localizedFolderName("identifiants", "Identifiants", en)).toBe("Credentials");
    expect(localizedFolderName("cartes", "Cartes bancaires", en)).toBe("Cards");
    expect(localizedFolderName("identites", "Identités", en)).toBe("Identities");
    expect(localizedFolderName("builtin-cartes", "Cartes bancaires", en)).toBe("Cards");
    expect(localizedFolderName("builtin-passkeys", "Passkeys", en)).toBe("Passkeys");
  });

  it("keeps custom folder names untouched", () => {
    expect(localizedFolderName("custom-folder", "Travail", en)).toBe("Travail");
  });
});
