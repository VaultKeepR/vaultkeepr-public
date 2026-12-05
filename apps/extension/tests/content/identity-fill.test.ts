


import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(
    `<html><body>
      <input type="text" name="email" id="email" autocomplete="email" />
      <input type="text" name="firstName" id="firstName" autocomplete="given-name" />
      <input type="text" name="lastName" id="lastName" autocomplete="family-name" />
      <input type="tel" name="phone" id="phone" autocomplete="tel" />
      <input type="text" name="company" id="company" autocomplete="organization" />
      <input type="text" name="fullName" id="fullName" autocomplete="name" />
      <select name="country" id="country" autocomplete="country">
        <option value="">--</option>
        <option value="FR">France</option>
        <option value="US">United States</option>
      </select>
    </body></html>`,
    "https://example.com"
  );
  for (const el of document.querySelectorAll("input, select")) {
    Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
    Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30, x: 0, y: 0, toJSON: () => {} })
    });
  }
});

describe("content-src/identity-fill.ts", () => {
  it("fillIdentityForm fills autocomplete-matched fields", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    const result = await fillIdentityForm({
      email: "test@example.com",
      firstName: "Jean",
      lastName: "Dupont",
      phone: "+33612345678",
      company: "Acme Corp",
      fullName: "Jean Dupont"
    });

    expect(result).toBe(true);
    expect((document.getElementById("email") as HTMLInputElement).value).toBe("test@example.com");
    expect((document.getElementById("firstName") as HTMLInputElement).value).toBe("Jean");
    expect((document.getElementById("lastName") as HTMLInputElement).value).toBe("Dupont");
    expect((document.getElementById("phone") as HTMLInputElement).value).toBe("+33612345678");
    expect((document.getElementById("company") as HTMLInputElement).value).toBe("Acme Corp");
  });

  it("fillIdentityForm fills select elements", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    await fillIdentityForm({ country: "FR" });
    expect((document.getElementById("country") as HTMLSelectElement).value).toBe("FR");
  });

  it("fillIdentityForm returns false when no matching fields", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    document.body.innerHTML = "<div></div>";
    const result = await fillIdentityForm({ email: "test@test.com" });
    expect(result).toBe(false);
  });

  it("fillIdentityForm handles partial data", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    const result = await fillIdentityForm({
      firstName: "Marie",
      email: "marie@test.com"
    });
    expect(result).toBe(true);
    expect((document.getElementById("firstName") as HTMLInputElement).value).toBe("Marie");
    expect((document.getElementById("email") as HTMLInputElement).value).toBe("marie@test.com");
  });
});




describe("identity-fill.ts — form grouping", () => {
  beforeEach(() => {
    setupDOM(
      `<html><body>
        <form id="checkout">
          <!-- Shipping section -->
          <fieldset class="shipping-section">
            <input type="text" name="shipping_first_name" autocomplete="shipping given-name" />
            <input type="text" name="shipping_last_name" autocomplete="shipping family-name" />
            <input type="text" name="shipping_address" autocomplete="shipping address-line1" />
            <input type="text" name="shipping_city" autocomplete="shipping address-level2" />
            <input type="text" name="shipping_zip" autocomplete="shipping postal-code" />
          </fieldset>
          <!-- Billing section -->
          <fieldset class="billing-section">
            <input type="text" name="billing_first_name" autocomplete="billing given-name" />
            <input type="text" name="billing_last_name" autocomplete="billing family-name" />
            <input type="text" name="billing_address" autocomplete="billing address-line1" />
            <input type="text" name="billing_city" autocomplete="billing address-level2" />
            <input type="text" name="billing_zip" autocomplete="billing postal-code" />
          </fieldset>
        </form>
      </body></html>`,
      "https://example.com"
    );
    for (const el of document.querySelectorAll("input")) {
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30, x: 0, y: 0, toJSON: () => {} })
      });
    }
  });

  const identity = {
    firstName: "Jean",
    lastName: "Dupont",
    address: "1 rue de la Paix",
    city: "Paris",
    zip: "75001"
  };

  it("fills only shipping fields when anchor is in shipping section", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    const shippingAnchor = document.querySelector('input[name="shipping_first_name"]') as HTMLInputElement;
    const result = await fillIdentityForm(identity, shippingAnchor);

    expect(result).toBe(true);
    expect((document.querySelector('input[name="shipping_first_name"]') as HTMLInputElement).value).toBe("Jean");
    expect((document.querySelector('input[name="shipping_last_name"]') as HTMLInputElement).value).toBe("Dupont");
    expect((document.querySelector('input[name="shipping_address"]') as HTMLInputElement).value).toBe("1 rue de la Paix");
    expect((document.querySelector('input[name="shipping_city"]') as HTMLInputElement).value).toBe("Paris");
    expect((document.querySelector('input[name="shipping_zip"]') as HTMLInputElement).value).toBe("75001");


    expect((document.querySelector('input[name="billing_first_name"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="billing_last_name"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="billing_address"]') as HTMLInputElement).value).toBe("");
  });

  it("fills only billing fields when anchor is in billing section", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    const billingAnchor = document.querySelector('input[name="billing_first_name"]') as HTMLInputElement;
    const result = await fillIdentityForm(identity, billingAnchor);

    expect(result).toBe(true);
    expect((document.querySelector('input[name="billing_first_name"]') as HTMLInputElement).value).toBe("Jean");
    expect((document.querySelector('input[name="billing_last_name"]') as HTMLInputElement).value).toBe("Dupont");
    expect((document.querySelector('input[name="billing_address"]') as HTMLInputElement).value).toBe("1 rue de la Paix");


    expect((document.querySelector('input[name="shipping_first_name"]') as HTMLInputElement).value).toBe("");
    expect((document.querySelector('input[name="shipping_address"]') as HTMLInputElement).value).toBe("");
  });

  it("fills best-scoring group when no anchor provided (shipping has more ac fields)", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");

    const result = await fillIdentityForm(identity);

    expect(result).toBe(true);

    const shippingFilled = (document.querySelector('input[name="shipping_first_name"]') as HTMLInputElement).value === "Jean";
    const billingFilled = (document.querySelector('input[name="billing_first_name"]') as HTMLInputElement).value === "Jean";
    expect(shippingFilled || billingFilled).toBe(true);

    expect(shippingFilled && billingFilled).toBe(false);
  });
});




describe("identity-fill.ts — single group (backward compat)", () => {
  beforeEach(() => {
    setupDOM(
      `<html><body>
        <form id="profile">
          <input type="text" name="first_name" autocomplete="given-name" />
          <input type="text" name="last_name" autocomplete="family-name" />
          <input type="email" name="email" autocomplete="email" />
        </form>
      </body></html>`,
      "https://example.com"
    );
    for (const el of document.querySelectorAll("input")) {
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30, x: 0, y: 0, toJSON: () => {} })
      });
    }
  });

  it("fills all fields in a single-form page without anchor", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    const result = await fillIdentityForm({
      firstName: "Alice",
      lastName: "Smith",
      email: "alice@test.com"
    });

    expect(result).toBe(true);
    expect((document.querySelector('input[name="first_name"]') as HTMLInputElement).value).toBe("Alice");
    expect((document.querySelector('input[name="last_name"]') as HTMLInputElement).value).toBe("Smith");
    expect((document.querySelector('input[name="email"]') as HTMLInputElement).value).toBe("alice@test.com");
  });
});




describe("identity-fill.ts — multi-language fill", () => {
  beforeEach(() => {
    setupDOM(
      `<html><body>
        <form id="form">
          <input type="text" name="vorname" />
          <input type="text" name="nachname" />
          <input type="text" name="strasse" />
          <input type="text" name="stadt" />
          <input type="text" name="postleitzahl" />
          <input type="tel" name="telefon" />
        </form>
      </body></html>`,
      "https://example.de"
    );
    for (const el of document.querySelectorAll("input")) {
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30, x: 0, y: 0, toJSON: () => {} })
      });
    }
  });

  it("fills German fields by name hints", async () => {
    const { fillIdentityForm } = await import("../../content-src/identity-fill");
    const result = await fillIdentityForm({
      firstName: "Hans",
      lastName: "Mueller",
      address: "Hauptstrasse 5",
      city: "Berlin",
      zip: "10115",
      phone: "+49301234567"
    });

    expect(result).toBe(true);
    expect((document.querySelector('input[name="vorname"]') as HTMLInputElement).value).toBe("Hans");
    expect((document.querySelector('input[name="nachname"]') as HTMLInputElement).value).toBe("Mueller");
    expect((document.querySelector('input[name="strasse"]') as HTMLInputElement).value).toBe("Hauptstrasse 5");
    expect((document.querySelector('input[name="stadt"]') as HTMLInputElement).value).toBe("Berlin");
    expect((document.querySelector('input[name="postleitzahl"]') as HTMLInputElement).value).toBe("10115");
    expect((document.querySelector('input[name="telefon"]') as HTMLInputElement).value).toBe("+49301234567");
  });
});