import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM, makeInput } from "./test-helper";




describe("parseAutocompleteTokens", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("filters shipping modifier, keeps field-type token", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");
    expect(parseAutocompleteTokens("shipping given-name")).toEqual(["given-name"]);
  });

  it("filters billing modifier, keeps field-type token", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");
    expect(parseAutocompleteTokens("billing postal-code")).toEqual(["postal-code"]);
  });

  it("filters section-* tokens", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");
    expect(parseAutocompleteTokens("section-shipping shipping given-name")).toEqual(["given-name"]);
  });

  it("filters home, work, mobile, fax, pager modifiers", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");
    expect(parseAutocompleteTokens("home tel")).toEqual(["tel"]);
    expect(parseAutocompleteTokens("work email")).toEqual(["email"]);
    expect(parseAutocompleteTokens("mobile tel")).toEqual(["tel"]);
    expect(parseAutocompleteTokens("fax tel")).toEqual(["tel"]);
    expect(parseAutocompleteTokens("pager tel")).toEqual(["tel"]);
  });

  it("returns empty array for modifier-only attributes", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");
    expect(parseAutocompleteTokens("shipping")).toEqual([]);
    expect(parseAutocompleteTokens("section-1")).toEqual([]);
    expect(parseAutocompleteTokens("shipping billing")).toEqual([]);
  });

  it("returns empty array for empty string", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");
    expect(parseAutocompleteTokens("")).toEqual([]);
  });

  it("handles multiple field-type tokens (returns all non-modifiers)", async () => {
    const { parseAutocompleteTokens } = await import("./identity-detect");

    expect(parseAutocompleteTokens("shipping given-name email")).toEqual(["given-name", "email"]);
  });
});




describe("detectIdentityField — autocomplete", () => {
  beforeEach(() => {
    setupDOM();
  });

  const autocompleteTests: Array<{
    ac: string;
    expected: string;
    desc: string;
  }> = [
  { ac: "given-name", expected: "firstName", desc: "given-name" },
  { ac: "family-name", expected: "lastName", desc: "family-name" },
  { ac: "name", expected: "fullName", desc: "name" },
  { ac: "email", expected: "email", desc: "email" },
  { ac: "tel", expected: "phone", desc: "tel" },
  { ac: "tel-national", expected: "phone", desc: "tel-national" },
  { ac: "street-address", expected: "address", desc: "street-address" },
  { ac: "address-line1", expected: "address", desc: "address-line1" },
  { ac: "postal-code", expected: "zip", desc: "postal-code" },
  { ac: "address-level2", expected: "city", desc: "address-level2" },
  { ac: "address-level1", expected: "state", desc: "address-level1" },
  { ac: "country-name", expected: "country", desc: "country-name" },
  { ac: "organization", expected: "company", desc: "organization" },
  { ac: "bday", expected: "birthDate", desc: "bday" },
  { ac: "honorific-prefix", expected: "title", desc: "honorific-prefix" },
  { ac: "address-line2", expected: "address2", desc: "address-line2" },
  { ac: "address-line3", expected: "address3", desc: "address-line3" },
  { ac: "additional-name", expected: "middleName", desc: "additional-name" },
  { ac: "organization-title", expected: "jobTitle", desc: "organization-title" },
  { ac: "sex", expected: "gender", desc: "sex" },
  { ac: "iban", expected: "iban", desc: "iban" },
  { ac: "bic", expected: "bic", desc: "bic" }];


  for (const { ac, expected, desc } of autocompleteTests) {
    it(`detects ${desc} as ${expected}`, async () => {
      const inp = makeInput({
        type: "text",
        name: "field",
        autocomplete: ac
      });
      const { detectIdentityField } = await import("./identity-detect");
      expect(detectIdentityField(inp)).toBe(expected);
    });
  }



  const tokenizedTests: Array<{ac: string;expected: string;desc: string;}> = [
  { ac: "shipping given-name", expected: "firstName", desc: "shipping given-name" },
  { ac: "shipping family-name", expected: "lastName", desc: "shipping family-name" },
  { ac: "shipping street-address", expected: "address", desc: "shipping street-address" },
  { ac: "shipping address-level2", expected: "city", desc: "shipping address-level2" },
  { ac: "shipping address-level1", expected: "state", desc: "shipping address-level1" },
  { ac: "shipping postal-code", expected: "zip", desc: "shipping postal-code" },
  { ac: "shipping country-name", expected: "country", desc: "shipping country-name" },
  { ac: "shipping tel", expected: "phone", desc: "shipping tel" },
  { ac: "billing given-name", expected: "firstName", desc: "billing given-name" },
  { ac: "billing postal-code", expected: "zip", desc: "billing postal-code" },
  { ac: "section-shipping shipping given-name", expected: "firstName", desc: "section+shipping given-name" },
  { ac: "section-1 billing address-level2", expected: "city", desc: "section+billing address-level2" }];


  for (const { ac, expected, desc } of tokenizedTests) {
    it(`detects ${desc} as ${expected}`, async () => {
      const inp = makeInput({
        type: "text",
        name: "field",
        autocomplete: ac
      });
      const { detectIdentityField } = await import("./identity-detect");
      expect(detectIdentityField(inp)).toBe(expected);
    });
  }
});




describe("detectIdentityField — keyword hints", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects firstName via name 'prenom'", async () => {
    const inp = makeInput({ type: "text", name: "prenom" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("firstName");
  });

  it("detects firstName via placeholder 'First name'", async () => {
    const inp = makeInput({
      type: "text",
      name: "first",
      placeholder: "First name"
    });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("firstName");
  });

  it("detects lastName via name 'nom_de_famille'", async () => {
    const inp = makeInput({ type: "text", name: "nom_de_famille" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("lastName");
  });

  it("detects email via name 'email'", async () => {
    const inp = makeInput({ type: "email", name: "email" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("email");
  });

  it("detects phone via name 'telephone'", async () => {
    const inp = makeInput({ type: "tel", name: "telephone" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("phone");
  });

  it("detects address via name 'adresse'", async () => {
    const inp = makeInput({ type: "text", name: "adresse" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("address");
  });

  it("detects city via name 'ville'", async () => {
    const inp = makeInput({ type: "text", name: "ville" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("city");
  });

  it("detects zip via name 'code_postal'", async () => {
    const inp = makeInput({ type: "text", name: "code_postal" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("zip");
  });

  it("detects company via name 'societe'", async () => {
    const inp = makeInput({ type: "text", name: "societe" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("company");
  });

  it("detects birthDate via placeholder", async () => {
    const inp = makeInput({
      type: "text",
      name: "birth",
      placeholder: "Date de naissance"
    });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("birthDate");
  });

  it("detects civility via name 'civility'", async () => {
    const inp = makeInput({ type: "text", name: "civility" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("civility");
  });
});




describe("detectIdentityField — excluded types", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns null for password field", async () => {
    const inp = makeInput({ type: "password", name: "email" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBeNull();
  });

  it("returns null for hidden field", async () => {
    const inp = makeInput({ type: "hidden", name: "first-name" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBeNull();
  });

  it("returns null for checkbox", async () => {
    const inp = makeInput({ type: "checkbox", name: "newsletter" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBeNull();
  });

  it("returns null for radio button", async () => {
    const inp = makeInput({ type: "radio", name: "gender" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBeNull();
  });

  it("returns null for submit button", async () => {
    const inp = makeInput({ type: "submit", name: "submit" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBeNull();
  });
});




describe("isIdentityFormField", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true for an identity field", async () => {
    const inp = makeInput({ type: "text", autocomplete: "given-name" });
    const { isIdentityFormField } = await import("./identity-detect");
    expect(isIdentityFormField(inp)).toBe(true);
  });

  it("returns false for a non-identity field", async () => {
    const inp = makeInput({ type: "text", name: "search" });
    const { isIdentityFormField } = await import("./identity-detect");
    expect(isIdentityFormField(inp)).toBe(false);
  });

  it("returns false for a password field", async () => {
    const inp = makeInput({ type: "password", name: "password" });
    const { isIdentityFormField } = await import("./identity-detect");
    expect(isIdentityFormField(inp)).toBe(false);
  });
});




describe("hasIdentityForm", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true when 3+ identity fields exist without password", async () => {
    makeInput({ type: "text", autocomplete: "given-name" });
    makeInput({ type: "text", autocomplete: "family-name" });
    makeInput({ type: "text", autocomplete: "email" });

    const { hasIdentityForm } = await import("./identity-detect");
    expect(hasIdentityForm()).toBe(true);
  });

  it("returns false when only 2 identity fields exist (no password)", async () => {
    makeInput({ type: "text", autocomplete: "given-name" });
    makeInput({ type: "text", autocomplete: "family-name" });

    const { hasIdentityForm } = await import("./identity-detect");
    expect(hasIdentityForm()).toBe(false);
  });

  it("returns false when 2 identity fields + password (login form)", async () => {
    makeInput({ type: "text", autocomplete: "given-name" });
    makeInput({ type: "text", autocomplete: "email" });
    makeInput({ type: "password", name: "password" });

    const { hasIdentityForm } = await import("./identity-detect");

    expect(hasIdentityForm()).toBe(false);
  });

  it("returns true when 3+ identity fields despite password", async () => {
    makeInput({ type: "text", autocomplete: "given-name" });
    makeInput({ type: "text", autocomplete: "family-name" });
    makeInput({ type: "text", autocomplete: "email" });
    makeInput({ type: "text", autocomplete: "street-address" });
    makeInput({ type: "password", name: "password" });

    const { hasIdentityForm } = await import("./identity-detect");

    expect(hasIdentityForm()).toBe(true);
  });

  it("returns false with no fields at all", async () => {
    const { hasIdentityForm } = await import("./identity-detect");
    expect(hasIdentityForm()).toBe(false);
  });
});




describe("countIdentityFields", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("counts the number of identity fields on the page", async () => {
    makeInput({ type: "text", autocomplete: "given-name" });
    makeInput({ type: "text", autocomplete: "family-name" });
    makeInput({ type: "text", autocomplete: "email" });
    makeInput({ type: "text", name: "search" });

    const { countIdentityFields } = await import("./identity-detect");
    expect(countIdentityFields()).toBe(3);
  });

  it("returns 0 when no identity fields", async () => {
    makeInput({ type: "text", name: "search" });

    const { countIdentityFields } = await import("./identity-detect");
    expect(countIdentityFields()).toBe(0);
  });
});




describe("detectIdentityField — multi-language", () => {
  beforeEach(() => {
    setupDOM();
  });


  it("detects firstName via name 'nombre' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "nombre" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("firstName");
  });

  it("detects lastName via name 'apellido' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "apellido" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("lastName");
  });

  it("detects address via name 'direccion' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "direccion" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("address");
  });

  it("detects city via name 'ciudad' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "ciudad" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("city");
  });

  it("detects zip via name 'codigo_postal' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "codigo_postal" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("zip");
  });

  it("detects phone via name 'telefono' (ES)", async () => {
    const inp = makeInput({ type: "tel", name: "telefono" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("phone");
  });

  it("detects company via name 'empresa' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "empresa" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("company");
  });

  it("detects birthDate via name 'fecha_nacimiento' (ES)", async () => {
    const inp = makeInput({ type: "text", name: "fecha_nacimiento" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("birthDate");
  });


  it("detects firstName via name 'vorname' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "vorname" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("firstName");
  });

  it("detects lastName via name 'nachname' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "nachname" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("lastName");
  });

  it("detects address via name 'strasse' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "strasse" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("address");
  });

  it("detects city via name 'stadt' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "stadt" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("city");
  });

  it("detects zip via name 'postleitzahl' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "postleitzahl" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("zip");
  });

  it("detects zip via name 'plz' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "plz" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("zip");
  });

  it("detects phone via name 'telefon' (DE)", async () => {
    const inp = makeInput({ type: "tel", name: "telefon" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("phone");
  });

  it("detects company via name 'firma' (DE)", async () => {
    const inp = makeInput({ type: "text", name: "firma" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("company");
  });


  it("detects firstName via name 'nome' (IT)", async () => {
    const inp = makeInput({ type: "text", name: "nome" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("firstName");
  });

  it("detects lastName via name 'cognome' (IT)", async () => {
    const inp = makeInput({ type: "text", name: "cognome" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("lastName");
  });

  it("detects address via name 'indirizzo' (IT)", async () => {
    const inp = makeInput({ type: "text", name: "indirizzo" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("address");
  });

  it("detects city via name 'citta' (IT)", async () => {
    const inp = makeInput({ type: "text", name: "citta" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("city");
  });

  it("detects zip via name 'cap' (IT)", async () => {
    const inp = makeInput({ type: "text", name: "cap" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("zip");
  });

  it("detects phone via name 'telefono' (IT)", async () => {
    const inp = makeInput({ type: "tel", name: "telefono" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("phone");
  });


  it("detects lastName via name 'sobrenome' (PT)", async () => {
    const inp = makeInput({ type: "text", name: "sobrenome" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("lastName");
  });

  it("detects address via name 'endereco' (PT)", async () => {
    const inp = makeInput({ type: "text", name: "endereco" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("address");
  });

  it("detects city via name 'cidade' (PT)", async () => {
    const inp = makeInput({ type: "text", name: "cidade" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("city");
  });

  it("detects phone via name 'telefone' (PT)", async () => {
    const inp = makeInput({ type: "tel", name: "telefone" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("phone");
  });


  it("detects firstName via name 'voornaam' (NL)", async () => {
    const inp = makeInput({ type: "text", name: "voornaam" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("firstName");
  });

  it("detects lastName via name 'achternaam' (NL)", async () => {
    const inp = makeInput({ type: "text", name: "achternaam" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("lastName");
  });

  it("detects address via name 'straat' (NL)", async () => {
    const inp = makeInput({ type: "text", name: "straat" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("address");
  });

  it("detects city via name 'stad' (NL)", async () => {
    const inp = makeInput({ type: "text", name: "stad" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("city");
  });

  it("detects zip via name 'postcode' (NL)", async () => {
    const inp = makeInput({ type: "text", name: "postcode" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("zip");
  });

  it("detects phone via name 'telefoon' (NL)", async () => {
    const inp = makeInput({ type: "tel", name: "telefoon" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("phone");
  });

  it("detects company via name 'bedrijf' (NL)", async () => {
    const inp = makeInput({ type: "text", name: "bedrijf" });
    const { detectIdentityField } = await import("./identity-detect");
    expect(detectIdentityField(inp)).toBe("company");
  });
});