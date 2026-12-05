


import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM } from "../../tests/helpers/dom-mock";

beforeEach(() => {
  setupDOM(
    `<html><body>
      <form id="login">
        <input type="text" name="username" autocomplete="username" />
        <input type="password" name="password" />
      </form>
      <form id="checkout">
        <input type="text" name="cc-number" autocomplete="cc-number" maxlength="16" inputmode="numeric" />
        <input type="text" name="cc-exp" autocomplete="cc-exp" />
        <input type="text" name="cc-csc" autocomplete="cc-csc" maxlength="4" />
        <input type="text" name="first-name" autocomplete="given-name" />
        <input type="text" name="last-name" autocomplete="family-name" />
        <input type="email" name="email" autocomplete="email" />
      </form>
      <form id="change-pw">
        <input type="password" name="current" autocomplete="current-password" />
        <input type="password" name="new" autocomplete="new-password" />
        <input type="password" name="confirm" placeholder="Confirm password" />
      </form>
    </body></html>`,
    "https://example.com/checkout"
  );


  const allInputs = document.querySelectorAll<HTMLInputElement>("input");
  allInputs.forEach((el, i) => {
    Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
    const rect = {
      width: 100, height: 20, top: i * 30, left: 0, right: 100,
      bottom: i * 30 + 20, x: 0, y: i * 30, toJSON: () => {}
    };
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: () => rect
    });
  });
});

describe("classifyFields (P0-1)", () => {
  it("excludes opted-out fields (P2-2)", async () => {

    const optOutInput = document.createElement("input");
    optOutInput.type = "text";
    optOutInput.name = "secret";
    optOutInput.setAttribute("data-1p-ignore", "");
    document.querySelector("#checkout")!.appendChild(optOutInput);

    Object.defineProperty(optOutInput, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(optOutInput, "offsetHeight", { configurable: true, value: 20 });
    Object.defineProperty(optOutInput, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ width: 100, height: 20, top: 1000, left: 0, right: 100, bottom: 1020, x: 0, y: 1000, toJSON: () => {} })
    });

    const { classifyFields, isFieldOptedOut } = await import(
      "../../content-src/autofill/field-model"
    );

    expect(isFieldOptedOut(optOutInput)).toBe(true);

    const fields = classifyFields();
    const optedOut = fields.filter((f) => f.el === optOutInput);
    expect(optedOut.length).toBe(0);
  });

  it("does NOT opt out autocomplete=off (browser hint, not PM opt-out)", async () => {
    const offInput = document.createElement("input");
    offInput.type = "text";
    offInput.name = "username";
    offInput.autocomplete = "off";
    document.querySelector("#checkout")!.appendChild(offInput);

    Object.defineProperty(offInput, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(offInput, "offsetHeight", { configurable: true, value: 20 });
    Object.defineProperty(offInput, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ width: 100, height: 20, top: 1100, left: 0, right: 100, bottom: 1120, x: 0, y: 1100, toJSON: () => {} })
    });

    const { classifyFields, isFieldOptedOut } = await import(
      "../../content-src/autofill/field-model"
    );
    expect(isFieldOptedOut(offInput)).toBe(false);
    const fields = classifyFields();
    const offFields = fields.filter((f) => f.el === offInput);
    expect(offFields.length).toBe(1);
  });

  it("allows autocomplete=off when data-vk-type override exists", async () => {
    const overriddenInput = document.createElement("input");
    overriddenInput.type = "text";
    overriddenInput.autocomplete = "off";
    overriddenInput.setAttribute("data-vk-type", "USERNAME");
    document.querySelector("#checkout")!.appendChild(overriddenInput);
    Object.defineProperty(overriddenInput, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(overriddenInput, "offsetHeight", { configurable: true, value: 20 });
    Object.defineProperty(overriddenInput, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ width: 100, height: 20, top: 1200, left: 0, right: 100, bottom: 1220, x: 0, y: 1200, toJSON: () => {} })
    });

    const { isFieldOptedOut, classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );

    expect(isFieldOptedOut(overriddenInput)).toBe(false);
    expect(classifyFields().find((field) => field.el === overriddenInput)?.type).toBe("username");
  });

  it("classifies login fields", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    const users = fields.filter((f) => f.type === "username");
    expect(users.length).toBeGreaterThanOrEqual(1);
  });

  it("classifies card fields by autocomplete", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    const numbers = fields.filter((f) => f.type === "card-number");
    const expiries = fields.filter((f) => f.type === "card-expiry");
    const cvvs = fields.filter((f) => f.type === "card-cvv");
    expect(numbers.length).toBeGreaterThanOrEqual(1);
    expect(expiries.length).toBeGreaterThanOrEqual(1);
    expect(cvvs.length).toBeGreaterThanOrEqual(1);

    for (const f of [...numbers, ...expiries, ...cvvs]) {
      expect(f.source).toBe("autocomplete");
    }
  });

  it("classifies identity fields by autocomplete", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    const firstNames = fields.filter((f) => f.type === "identity-firstName");
    const lastNames = fields.filter((f) => f.type === "identity-lastName");
    expect(firstNames.length).toBeGreaterThanOrEqual(1);
    expect(lastNames.length).toBeGreaterThanOrEqual(1);
    for (const f of [...firstNames, ...lastNames]) {
      expect(f.source).toBe("autocomplete");
    }
  });

  it("classifies email field via qualifier table", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();

    const emailFields = fields.filter((f) => f.type === "email");
    expect(emailFields.length).toBeGreaterThanOrEqual(1);
    expect(emailFields[0].confidence).toBe(100);
    expect(emailFields[0].source).toBe("autocomplete");
  });

  it("classifies change-password fields", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    const currentPw = fields.filter((f) => f.type === "password-current");
    const newPw = fields.filter((f) => f.type === "password-new");
    const confirmPw = fields.filter((f) => f.type === "password-confirm");
    expect(currentPw.length).toBeGreaterThanOrEqual(1);
    expect(newPw.length).toBeGreaterThanOrEqual(1);
    expect(confirmPw.length).toBeGreaterThanOrEqual(1);
  });

  it("deduplicates: each element appears only once", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    const els = fields.map((f) => f.el);
    const unique = new Set(els);
    expect(unique.size).toBe(els.length);
  });

  it("returns groupKey for every field", async () => {
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    for (const f of fields) {
      expect(f.groupKey).toBeTruthy();
    }
  });

  it("classifies expanded identity types (address2/middleName)", async () => {
    const add = (attrs: Record<string, string>, formId: string) => {
      const el = document.createElement("input");
      el.type = "text";
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ width: 100, height: 20, top: 1300, left: 0, right: 100, bottom: 1320, x: 0, y: 1300, toJSON: () => {} })
      });
      document.querySelector(`#${formId}`)!.appendChild(el);
      return el;
    };
    add({ autocomplete: "address-line2", name: "addr2" }, "checkout");
    add({ autocomplete: "additional-name", name: "middle" }, "checkout");
    add({ autocomplete: "organization-title", name: "job" }, "checkout");
    add({ autocomplete: "sex", name: "gender" }, "checkout");

    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    expect(fields.some((f) => f.type === "identity-address2")).toBe(true);
    expect(fields.some((f) => f.type === "identity-middleName")).toBe(true);
    expect(fields.some((f) => f.type === "identity-jobTitle")).toBe(true);
    expect(fields.some((f) => f.type === "identity-gender")).toBe(true);
  });

  it("classifies card-type (cc-type) token", async () => {
    const el = document.createElement("select");
    el.name = "card-type";
    el.autocomplete = "cc-type";
    el.innerHTML = "<option value='visa'>Visa</option>";
    Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
    Object.defineProperty(el, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ width: 100, height: 20, top: 1400, left: 0, right: 100, bottom: 1420, x: 0, y: 1400, toJSON: () => {} })
    });
    document.querySelector("#checkout")!.appendChild(el);
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    expect(fields.some((f) => f.type === "card-type")).toBe(true);
  });

  it("does not classify placeholder tokens photo/url/language", async () => {
    const add = (name: string) => {
      const el = document.createElement("input");
      el.type = "text";
      el.name = name;
      el.setAttribute("autocomplete", name);
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ width: 100, height: 20, top: 1500, left: 0, right: 100, bottom: 1520, x: 0, y: 1500, toJSON: () => {} })
      });
      document.querySelector("#checkout")!.appendChild(el);
      return el;
    };
    add("photo");
    add("url");
    add("language");
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();

    const typed = fields.filter((f) =>
    ["photo", "url", "language"].includes((f.el as HTMLInputElement).name)
    );
    expect(typed.every((f) => f.type.startsWith("identity-") === false)).toBe(true);
  });

  it("classifies bank fields (iban/bic/bankAccount/routingNumber)", async () => {
    const add = (autocomplete: string, name: string) => {
      const el = document.createElement("input");
      el.type = "text";
      el.name = name;
      el.setAttribute("autocomplete", autocomplete);
      Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
      Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ width: 100, height: 20, top: 1600, left: 0, right: 100, bottom: 1620, x: 0, y: 1600, toJSON: () => {} })
      });
      document.querySelector("#checkout")!.appendChild(el);
      return el;
    };
    add("iban", "iban");
    add("bic", "bic");
    add("bank-account", "account");
    add("routing-number", "routing");
    const { classifyFields } = await import(
      "../../content-src/autofill/field-model"
    );
    const fields = classifyFields();
    expect(fields.some((f) => f.type === "identity-iban")).toBe(true);
    expect(fields.some((f) => f.type === "identity-bic")).toBe(true);
    expect(fields.some((f) => f.type === "identity-bankAccount")).toBe(true);
    expect(fields.some((f) => f.type === "identity-routingNumber")).toBe(true);
  });
});