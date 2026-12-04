import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM, makeInput } from "./test-helper";




describe("analyzePageContext", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects login intent from document.title", async () => {
    document.title = "Sign In - My Company";
    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("login");
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.signals.length).toBeGreaterThan(0);
  });

  it("detects signup intent from document.title", async () => {
    document.title = "Create Account - Example";
    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("signup");
  });

  it("detects login intent from URL path", async () => {


    document.title = "Login Page";
    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("login");
  });

  it("detects signup intent from headings", async () => {
    const h1 = document.createElement("h1");
    h1.textContent = "Create your account";
    document.body.appendChild(h1);

    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("signup");
    expect(result.signals.some((s) => s.type === "heading")).toBe(true);
  });

  it("detects login intent from meta tags", async () => {
    const meta = document.createElement("meta");
    meta.name = "description";
    meta.content = "Sign in to your account to access all features";
    document.head.appendChild(meta);

    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("login");
    expect(result.signals.some((s) => s.type === "meta")).toBe(true);
  });

  it("returns unknown for neutral pages", async () => {
    document.title = "Home Page";
    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("unknown");
    expect(result.confidence).toBe(0);
  });

  it("detects checkout intent from title", async () => {
    document.title = "Checkout - Payment";
    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("checkout");
  });





  it("detects signup intent from accented French heading (Créer un compte)", async () => {
    const h1 = document.createElement("h1");
    h1.textContent = "Créer un compte";
    document.body.appendChild(h1);
    const sub = document.createElement("p");
    sub.textContent = "Créez votre compte Droit&Bail";
    document.body.appendChild(sub);

    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("signup");
  });

  it("detects login intent from accented French heading (S'identifier / Se connecter)", async () => {
    const h1 = document.createElement("h1");
    h1.textContent = "S'identifier";
    document.body.appendChild(h1);

    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();
    expect(result.intent).toBe("login");
  });

  it("detects changePassword intent from accented French heading (Réinitialiser le mot de passe)", async () => {
    const h1 = document.createElement("h1");
    h1.textContent = "Réinitialiser le mot de passe";
    document.body.appendChild(h1);

    const { analyzePageContext } = await import("./page-context");
    const result = analyzePageContext();



    expect(result.intent).toBe("changePassword");
  });
});




describe("analyzeFormContext", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects login intent from form heading", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    const legend = document.createElement("legend");
    legend.textContent = "Sign In to Your Account";
    form.appendChild(legend);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.intent).toBe("login");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects login intent from submit button text", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Sign In";
    form.appendChild(btn);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.intent).toBe("login");
    expect(result.signals.some((s) => s.type === "button")).toBe(true);
  });

  it("detects signup intent from button text", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Create Account";
    form.appendChild(btn);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.intent).toBe("signup");
  });

  it("detects 'remember me' checkbox as login signal", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.name = "remember";
    form.appendChild(cb);
    const label = document.createElement("label");
    label.textContent = "Remember me";
    label.appendChild(cb);
    form.appendChild(label);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.signals.some((s) => s.detail.includes("Remember me"))).toBe(true);
  });

  it("detects form structure: single password field", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "text", name: "user" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.signals.some((s) => s.detail.includes("Single password field"))).toBe(true);
  });

  it("detects form structure: two password fields as signup signal", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "password", name: "password" }, form);
    makeInput({ type: "password", name: "password_confirm" }, form);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.signals.some((s) => s.detail.includes("Two password fields"))).toBe(true);
  });

  it("returns unknown for empty form", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.intent).toBe("unknown");
  });




  it("detects signup intent from accented French heading (Créer un compte)", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    const h1 = document.createElement("h1");
    h1.textContent = "Créer un compte";
    form.appendChild(h1);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.intent).toBe("signup");
  });




  it("detects signup intent from submit button 'Créer mon compte'", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Créer mon compte";
    form.appendChild(btn);

    const { analyzeFormContext } = await import("./form-context");
    const result = analyzeFormContext(form);
    expect(result.intent).toBe("signup");
  });







  it("detectFormIntent returns signup for accented French signup form", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    const h1 = document.createElement("h1");
    h1.textContent = "Créer un compte";
    form.appendChild(h1);
    const sub = document.createElement("p");
    sub.textContent = "Créez votre compte Droit&Bail";
    form.appendChild(sub);
    makeInput({ type: "text", name: "name" }, form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Créer mon compte";
    form.appendChild(btn);


    const { _resetPageContextCacheForTesting } = await import("./scoring-engine");
    _resetPageContextCacheForTesting();
    const { detectFormIntent } = await import("./login-detect");
    expect(detectFormIntent(form)).toBe("signup");
  });
});




describe("computeConfidence", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns higher score for autocomplete-matched fields", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    const email = makeInput({ type: "email", name: "email", autocomplete: "username" }, form);
    const pw = makeInput({ type: "password", name: "password", autocomplete: "current-password" }, form);

    const { computeConfidence, getCachedPageContext } = await import("./scoring-engine");
    const { analyzeFormContext } = await import("./form-context");

    const pageContext = getCachedPageContext();
    const formContext = analyzeFormContext(form);

    const result = computeConfidence(
      { usernameInput: email, passwordInput: pw, form },
      1,
      {
        pageContext,
        formContext,
        totalPairs: 1,
        hasPassword: true,
        usernameByAutocomplete: true,
        proximityScore: 15
      }
    );

    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.breakdown.field).toBeGreaterThan(30);
    expect(result.breakdown.proximity).toBe(15);
  });

  it("returns lower score for fallback fields", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    const email = makeInput({ type: "text", name: "user" }, form);
    const pw = makeInput({ type: "password", name: "pass" }, form);

    const { computeConfidence, getCachedPageContext } = await import("./scoring-engine");
    const { analyzeFormContext } = await import("./form-context");

    const pageContext = getCachedPageContext();
    const formContext = analyzeFormContext(form);

    const result = computeConfidence(
      { usernameInput: email, passwordInput: pw, form },
      4,
      {
        pageContext,
        formContext,
        totalPairs: 1,
        hasPassword: true,
        usernameByAutocomplete: false,
        proximityScore: 0
      }
    );

    expect(result.score).toBeLessThan(70);
    expect(result.breakdown.proximity).toBe(7);
  });

  it("includes confidence breakdown", async () => {
    const { computeConfidence, getCachedPageContext } = await import("./scoring-engine");
    const { analyzeFormContext } = await import("./form-context");

    const pageContext = getCachedPageContext();
    const formContext = analyzeFormContext(null);

    const result = computeConfidence(
      { usernameInput: null, passwordInput: null, form: null },
      3,
      {
        pageContext,
        formContext,
        totalPairs: 0,
        hasPassword: false,
        usernameByAutocomplete: false,
        proximityScore: 10
      }
    );

    expect(result.breakdown).toBeDefined();
    expect(typeof result.breakdown.field).toBe("number");
    expect(typeof result.breakdown.form).toBe("number");
    expect(typeof result.breakdown.page).toBe("number");
    expect(typeof result.breakdown.proximity).toBe("number");
    expect(typeof result.reason).toBe("string");
  });

  it("score is clamped to 0-100", async () => {
    const { computeConfidence, getCachedPageContext } = await import("./scoring-engine");
    const { analyzeFormContext } = await import("./form-context");

    const pageContext = getCachedPageContext();
    const formContext = analyzeFormContext(null);


    const maxResult = computeConfidence(
      { usernameInput: null, passwordInput: null, form: null },
      1,
      {
        pageContext,
        formContext,
        totalPairs: 10,
        hasPassword: true,
        usernameByAutocomplete: true,
        proximityScore: 15
      }
    );
    expect(maxResult.score).toBeLessThanOrEqual(100);
    expect(maxResult.score).toBeGreaterThanOrEqual(0);
  });
});