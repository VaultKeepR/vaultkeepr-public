import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";




describe("detectCardField — autocomplete attribute", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects cc-number via autocomplete", async () => {
    const inp = makeInput({
      type: "text",
      name: "card",
      autocomplete: "cc-number"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });

  it("detects cc-exp via autocomplete", async () => {
    const inp = makeInput({
      type: "text",
      name: "exp",
      autocomplete: "cc-exp"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("expiry");
  });

  it("detects cc-exp-month via autocomplete", async () => {
    const inp = makeInput({
      type: "text",
      name: "month",
      autocomplete: "cc-exp-month"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("expiryMonth");
  });

  it("detects cc-exp-year via autocomplete", async () => {
    const inp = makeInput({
      type: "text",
      name: "year",
      autocomplete: "cc-exp-year"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("expiryYear");
  });

  it("detects cc-csc via autocomplete", async () => {
    const inp = makeInput({
      type: "text",
      name: "cvv",
      autocomplete: "cc-csc"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("cvv");
  });

  it("detects cc-name via autocomplete", async () => {
    const inp = makeInput({
      type: "text",
      name: "holder",
      autocomplete: "cc-name"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("holder");
  });
});




describe("detectCardField — keyword matching", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects card number via name attribute", async () => {
    const inp = makeInput({ type: "text", name: "cardnumber" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });

  it("detects card number via placeholder", async () => {
    const inp = makeInput({
      type: "text",
      name: "ccnum",
      placeholder: "Card Number"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });

  it("does not infer a card from a standalone generic expdate placeholder", async () => {
    const inp = makeInput({
      type: "text",
      name: "expdate",
      placeholder: "MM/YY"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("detects CVV via name", async () => {
    const inp = makeInput({ type: "text", name: "cvv" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("cvv");
  });

  it("detects CVV via placeholder", async () => {
    const inp = makeInput({
      type: "text",
      name: "code",
      placeholder: "CVV"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("cvv");
  });

  it("detects cardholder via name", async () => {
    const inp = makeInput({ type: "text", name: "cardholder" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("holder");
  });

  it("detects cardholder via placeholder (French)", async () => {
    const inp = makeInput({
      type: "text",
      name: "nom",
      placeholder: "Titulaire de la carte"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("holder");
  });

  it("does not infer a card from standalone exp_month", async () => {
    const inp = makeInput({ type: "text", name: "exp_month" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does not infer a card from standalone annee", async () => {
    const inp = makeInput({ type: "text", name: "annee" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does not infer a card from a standalone month placeholder", async () => {
    const inp = makeInput({
      type: "text",
      name: "month",
      placeholder: "Mois"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });
});




describe("detectCardField — numeric heuristic", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects card number via maxLength + inputmode=numeric", async () => {
    const inp = makeInput({
      type: "text",
      name: "cc",
      maxLength: "16",
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });

  it("returns null for OTP field with numeric inputmode", async () => {
    const inp = makeInput({
      type: "text",
      name: "otp",
      maxLength: "6",
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("returns null for coupon field with numeric inputmode", async () => {
    const inp = makeInput({
      type: "text",
      name: "coupon",
      maxLength: "16",
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("returns null for phone field with numeric inputmode", async () => {
    const inp = makeInput({
      type: "tel",
      name: "phone",
      maxLength: "15",
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });
});









describe("detectCardField — pan hint word boundary (regression)", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("does NOT detect 'panel' as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "panel-id",
      maxLength: 16
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'company' as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "company_name"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'Japan' (in a label) as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "country",
      placeholder: "Japan"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'expand' (id) as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "search",
      id: "expand-toggle"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'companion' as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "companion-row"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'span' (a CSS class-like name) as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "span-row"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'pancake' (a slider name) as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "pancake-slider"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'Panasonic' (in label) as a card number field", async () => {
    const inp = makeInput({
      type: "text",
      name: "product",
      placeholder: "Panasonic product page"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("DOES detect a true PAN field (autocomplete=cc-number) when other attrs are noisy", async () => {



    const inp = makeInput({
      type: "text",
      name: "panel-payment",
      autocomplete: "cc-number",
      placeholder: "Japan office — card number"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });

  it("DOES detect a true PAN field via placeholder 'PAN' as a standalone word", async () => {
    const inp = makeInput({
      type: "text",
      name: "primary",
      placeholder: "PAN"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });
});









describe("detectCardField — French hints word boundary (regression)", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("does NOT detect 'annee_naissance' (year of birth) as card expiry year", async () => {
    const inp = makeInput({
      type: "text",
      name: "annee_naissance"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'mois_cotisation' (contribution month) as card expiry month", async () => {
    const inp = makeInput({
      type: "text",
      name: "mois_cotisation"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect 'experience' (job experience) as card expiry", async () => {
    const inp = makeInput({
      type: "text",
      name: "experience-years"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does not treat a standalone year/Année as banking context", async () => {
    const inp = makeInput({
      type: "text",
      name: "year",
      placeholder: "Année"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does not treat a standalone Mois as banking context", async () => {
    const inp = makeInput({
      type: "text",
      name: "month",
      placeholder: "Mois"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });
});











describe("detectCardField — extended anti-FP on numeric heuristic (regression)", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("rejects an IBAN field via name", async () => {
    const inp = makeInput({
      type: "text",
      name: "iban",
      maxLength: 27,
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("rejects a SIRET field via placeholder", async () => {
    const inp = makeInput({
      type: "text",
      name: "company-id",
      maxLength: 14,
      inputmode: "numeric",
      placeholder: "SIRET"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("rejects an 'account number' field via placeholder (French)", async () => {
    const inp = makeInput({
      type: "text",
      name: "acc",
      maxLength: 16,
      inputmode: "numeric",
      placeholder: "N° de compte"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("rejects a SWIFT/BIC field via name", async () => {
    const inp = makeInput({
      type: "text",
      name: "swift",
      maxLength: 11,
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("rejects a 'postal' / 'zip' field via name", async () => {
    const inp = makeInput({
      type: "text",
      name: "postal_code",
      maxLength: 16,
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("rejects a 'barcode' / 'sku' field", async () => {
    const inp = makeInput({
      type: "text",
      name: "barcode",
      maxLength: 14,
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("rejects a 'quote' / 'po_number' field", async () => {
    const inp = makeInput({
      type: "text",
      name: "po_number",
      maxLength: 16,
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("DOES still detect a card-like field when no anti-FP token matches", async () => {
    const inp = makeInput({
      type: "text",
      name: "cardnum",
      maxLength: 16,
      inputmode: "numeric"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBe("number");
  });
});







describe("detectCardField — real-world non-card forms (regression)", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("does NOT detect a 'name' text field (no card-related attribute)", async () => {
    const inp = makeInput({
      type: "text",
      name: "site-name"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect a 'URL' text field (placeholder='Ancre du lien')", async () => {
    const inp = makeInput({
      type: "text",
      name: "anchor",
      placeholder: "Ancre du lien"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect an 'email' input as a card field", async () => {
    const inp = makeInput({
      type: "email",
      name: "contact"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect a 'URL' input as a card field", async () => {
    const inp = makeInput({
      type: "url",
      name: "website"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("does NOT detect a description textarea (no card hints)", async () => {
    const inp = makeInput({
      type: "text",
      name: "description"
    });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });
});




describe("detectCardField — false positives", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns null for password field", async () => {
    const inp = makeInput({ type: "password", name: "password" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("returns null for hidden field", async () => {
    const inp = makeInput({ type: "hidden", name: "cc-number" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("returns null for checkbox", async () => {
    const inp = makeInput({ type: "checkbox", name: "remember" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });

  it("returns null for a search input named 'number'", async () => {
    const inp = makeInput({ type: "search", name: "number" });
    const { detectCardField } = await import("./card-detect");
    expect(detectCardField(inp)).toBeNull();
  });
});




describe("isCardField", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true for a card number field", async () => {
    const inp = makeInput({ type: "text", autocomplete: "cc-number" });
    const { isCardField } = await import("./card-detect");
    expect(isCardField(inp)).toBe(true);
  });

  it("returns false for a non-card field", async () => {
    const inp = makeInput({ type: "text", name: "email" });
    const { isCardField } = await import("./card-detect");
    expect(isCardField(inp)).toBe(false);
  });
});




describe("findCardFormFields", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("finds all card fields on the page", async () => {
    makeInput({ type: "text", name: "cc", autocomplete: "cc-number" });
    makeInput({ type: "text", name: "exp", autocomplete: "cc-exp" });
    makeInput({ type: "text", name: "cvv", autocomplete: "cc-csc" });
    makeInput({ type: "text", name: "holder", autocomplete: "cc-name" });

    const { findCardFormFields } = await import("./card-detect");
    const groups = findCardFormFields();



    expect(groups.size).toBe(1);
    const group = groups.values().next().value as Map<string, unknown>;
    expect(group.get("number")).not.toBeUndefined();
    expect(group.get("expiry")).not.toBeUndefined();
    expect(group.get("cvv")).not.toBeUndefined();
    expect(group.get("holder")).not.toBeUndefined();
  });

  it("returns empty map when no card fields present", async () => {
    makeInput({ type: "text", name: "email" });
    makeInput({ type: "password", name: "password" });

    const { findCardFormFields } = await import("./card-detect");
    const fields = findCardFormFields();
    expect(fields.size).toBe(0);
  });
});




describe("fillCardForm", () => {
  beforeEach(() => {
    setupDOM();
    // fillCardForm scans under a 50ms performance.now() budget
    // (withMaxExecutionTime): on a cold JIT the scan aborts mid-loop and
    // skips later fields, making this suite order-dependent. Freeze the
    // clock so the scan always completes.
    vi.spyOn(performance, "now").mockReturnValue(1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fills all card fields with combined expiry", async () => {
    const num = makeInput({
      type: "text",
      name: "cc",
      autocomplete: "cc-number"
    });
    const exp = makeInput({
      type: "text",
      name: "exp",
      autocomplete: "cc-exp"
    });
    const cvv = makeInput({
      type: "text",
      name: "cvv",
      autocomplete: "cc-csc"
    });
    const holder = makeInput({
      type: "text",
      name: "holder",
      autocomplete: "cc-name"
    });

    const { fillCardForm } = await import("./card-detect");
    const result = fillCardForm({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "John Doe"
    });

    expect(result).toBe(true);

    expect(num.value).toBe("4111111111111111");
    expect(exp.value).toBe("12/28");
    expect(cvv.value).toBe("123");
    expect(holder.value).toBe("John Doe");
  });

  it("fills combined expiry from a select", async () => {
    makeInput({ type: "text", name: "cc", autocomplete: "cc-number" });
    const sel = document.createElement("select");
    sel.name = "cc-expiry";
    sel.id = "cc-expiry";
    for (const v of ["11/2024", "12/2025", "01/2026"]) {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    }
    document.body.appendChild(sel);
    // jsdom has no layout: mimic makeInput's visibility mocks so the select is eligible.
    Object.defineProperty(sel, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(sel, "offsetHeight", { configurable: true, value: 20 });
    Object.defineProperty(sel, "getBoundingClientRect", {
      configurable: true,
      value: (): DOMRect =>
        ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20, x: 0, y: 0, toJSON: () => {} }) as DOMRect
    });

    const { fillCardForm } = await import("./card-detect");
    expect(
      fillCardForm({
        fullNumber: "4111111111111111",
        expiry: "12/25",
        cvv: "123",
        cardholderName: "John Doe"
      })
    ).toBe(true);
    expect(sel.value).toBe("12/2025");
  });

  it("fills split expiry (month + year)", async () => {
    makeInput({ type: "text", name: "cc", autocomplete: "cc-number" });
    const month = makeInput({
      type: "text",
      name: "month",
      autocomplete: "cc-exp-month"
    });
    const year = makeInput({
      type: "text",
      name: "year",
      autocomplete: "cc-exp-year"
    });
    makeInput({ type: "text", name: "cvv", autocomplete: "cc-csc" });
    makeInput({ type: "text", name: "holder", autocomplete: "cc-name" });

    const { fillCardForm } = await import("./card-detect");
    const result = fillCardForm({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "Jane Doe"
    });

    expect(result).toBe(true);
    expect(month.value).toBe("12");
    expect(year.value).toBe("28");
  });

  it("returns false when no card fields exist", async () => {
    makeInput({ type: "text", name: "email" });

    const { fillCardForm } = await import("./card-detect");
    const result = fillCardForm({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "John Doe"
    });

    expect(result).toBe(false);
  });
});




describe("reautofillCardOnRefocus", () => {
  beforeEach(() => {
    setupDOM();
    // Same 50ms scan budget as fillCardForm — freeze the clock (see above).
    vi.spyOn(performance, "now").mockReturnValue(1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("re-fills the card number when the provider clears it on refocus", async () => {
    const num = makeInput({
      type: "text",
      name: "cc",
      autocomplete: "cc-number"
    });
    makeInput({ type: "text", name: "cvv", autocomplete: "cc-csc" });

    const { reautofillCardOnRefocus } = await import("./card-detect");
    const detach = reautofillCardOnRefocus({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "John Doe"
    });


    num.value = "";
    num.dispatchEvent(new Event("focus", { bubbles: true }));
    expect(num.value).toBe("4111111111111111");

    detach();
  });

  it("does NOT overwrite a value the user typed or edited", async () => {
    const num = makeInput({
      type: "text",
      name: "cc",
      autocomplete: "cc-number"
    });

    const { reautofillCardOnRefocus } = await import("./card-detect");
    const detach = reautofillCardOnRefocus({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "John Doe"
    });

    num.value = "5555 5555 5555 4444";
    num.dispatchEvent(new Event("focus", { bubbles: true }));
    expect(num.value).toBe("5555 5555 5555 4444");

    detach();
  });

  it("detach stops further re-fills", async () => {
    const num = makeInput({
      type: "text",
      name: "cc",
      autocomplete: "cc-number"
    });

    const { reautofillCardOnRefocus } = await import("./card-detect");
    const detach = reautofillCardOnRefocus({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "John Doe"
    });
    detach();

    num.value = "";
    num.dispatchEvent(new Event("focus", { bubbles: true }));
    expect(num.value).toBe("");
  });
});