












import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM, makeInput } from "./test-helper";
import {
  analyzeFormContext,
  type FormSignal,
  type SignalIntent } from
"./form-context";

describe("FormSignal typing (Fix #6)", () => {
  beforeEach(() => setupDOM());

  it("every emitted FormSignal carries an intent field", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "text", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { signals } = analyzeFormContext(form);
    for (const s of signals) {


      expect([
      "login",
      "signup",
      "checkout",
      "changePassword",
      "identity",
      "neutral"]
      ).toContain(s.intent);
    }
  });

  it("emits 'login' for a form with a 'Sign in' submit button + single password", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Sign in";
    form.appendChild(btn);

    const result = analyzeFormContext(form);
    expect(result.intent).toBe("login");
    expect(result.signals.some((s) => s.intent === "login")).toBe(true);
  });

  it("emits 'signup' for a form with 'Create account' button", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Create account";
    form.appendChild(btn);

    const result = analyzeFormContext(form);
    expect(result.intent).toBe("signup");
  });

  it("emits 'changePassword' for current+new password fields", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({
      type: "password",
      name: "current_password",
      autocomplete: "current-password"
    }, form);
    makeInput({
      type: "password",
      name: "new_password",
      autocomplete: "new-password"
    }, form);

    const result = analyzeFormContext(form);
    expect(result.intent).toBe("changePassword");

    const cpSignals = result.signals.filter((s) => s.intent === "changePassword");
    expect(cpSignals.length).toBeGreaterThan(0);
  });

  it("emits 'signup' for two password fields (without current+new distinction)", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "password", name: "password" }, form);
    makeInput({ type: "password", name: "password_confirm" }, form);

    const result = analyzeFormContext(form);
    expect(result.intent).toBe("signup");
  });

  it("emits 'unknown' for an identity form (no public intent — Fathom takes over)", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);

    makeInput({ type: "text", name: "firstName" }, form);
    makeInput({ type: "text", name: "lastName" }, form);
    makeInput({ type: "text", name: "address" }, form);
    makeInput({ type: "text", name: "city" }, form);
    makeInput({ type: "text", name: "zip" }, form);

    const result = analyzeFormContext(form);


    expect(result.intent).toBe("unknown");

    const idSignals = result.signals.filter((s) => s.intent === "identity");
    expect(idSignals.length).toBeGreaterThan(0);
  });
});

describe("classifyFormSignals — no string matching on detail (Fix #6 regression)", () => {







  it("does not misattribute weight when a detail contains multiple intent keywords", async () => {





    const form = document.createElement("form");
    document.body.appendChild(form);

    const h1 = document.createElement("h1");
    h1.textContent = "Login to your existing account or sign up for free";
    form.appendChild(h1);

    const h2 = document.createElement("h2");
    h2.textContent = "Sign up";
    form.appendChild(h2);

    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Create account";
    form.appendChild(btn);
    makeInput({ type: "email", name: "email", autocomplete: "email" }, form);
    makeInput({ type: "password", name: "password", autocomplete: "new-password" }, form);

    const result = analyzeFormContext(form);



    expect(result.intent).toBe("signup");
  });
});

describe("FormSignal intent type — strict", () => {
  it("SignalIntent is a closed union", () => {

    const signals: FormSignal[] = [
    { type: "heading", intent: "login", weight: 1, detail: "" },
    { type: "button", intent: "signup", weight: 1, detail: "" },
    { type: "oauth", intent: "login", weight: 1, detail: "" },
    { type: "structure", intent: "changePassword", weight: 1, detail: "" },
    { type: "structure", intent: "identity", weight: 1, detail: "" },
    { type: "structure", intent: "checkout", weight: 1, detail: "" },
    { type: "structure", intent: "neutral", weight: 1, detail: "" }];

    const intents: SignalIntent[] = signals.map((s) => s.intent);
    expect(intents).toEqual([
    "login",
    "signup",
    "login",
    "changePassword",
    "identity",
    "checkout",
    "neutral"]
    );
  });
});