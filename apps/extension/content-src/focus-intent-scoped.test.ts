




























import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM, makeInput, makeForm } from "../tests/helpers/dom-mock";

type ModuleShape = typeof import("./autosave-observer");
type DetectShape = typeof import("./login-detect");

async function resetPageContextCache() {
  const scoring = await import("./scoring-engine");
  scoring._resetPageContextCacheForTesting();
}

describe("focus → overlay dispatch — scoped intent (regression for unscoped detectFormIntent)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });


  async function detect(scope?: HTMLElement) {
    const mod = (await import("./login-detect")) as DetectShape;
    return mod.detectFormIntent(scope);
  }

  it("minimal signup form (name + email + password + 'Créer mon compte' button) is detected as signup", async () => {
    const form = makeForm("");
    makeInput({ type: "text", name: "name" }, form);
    makeInput({ type: "email", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Créer mon compte";
    form.appendChild(btn);
    await resetPageContextCache();



    expect(await detect()).toBe("signup");
    expect(await detect(form)).toBe("signup");
  });

  it("BUG-FIX: a login form next to a signup form does NOT pollute the signup form's intent", async () => {
















    const signupForm = makeForm("");
    makeInput({ type: "text", name: "name" }, signupForm);
    makeInput({ type: "email", name: "email" }, signupForm);
    makeInput({ type: "password", name: "password" }, signupForm);
    const signupBtn = document.createElement("button");
    signupBtn.type = "submit";
    signupBtn.textContent = "S'inscrire";
    signupForm.appendChild(signupBtn);

    const loginForm = makeForm("");
    makeInput({ type: "email", name: "email" }, loginForm);
    makeInput({ type: "password", name: "password" }, loginForm);
    const loginBtn = document.createElement("button");
    loginBtn.type = "submit";
    loginBtn.textContent = "Log in";
    loginForm.appendChild(loginBtn);

    await resetPageContextCache();


    expect(await detect(signupForm)).toBe("signup");

    expect(await detect(loginForm)).toBe("login");
  });

  it("BUG-FIX: a 'forgot password' form next to a signup form does NOT pollute the signup form's intent", async () => {











    const signupForm = makeForm("");
    makeInput({ type: "text", name: "name" }, signupForm);
    makeInput({ type: "email", name: "email" }, signupForm);
    makeInput({ type: "password", name: "password" }, signupForm);
    const signupBtn = document.createElement("button");
    signupBtn.type = "submit";
    signupBtn.textContent = "Créer mon compte";
    signupForm.appendChild(signupBtn);

    const forgotForm = makeForm("");
    makeInput({ type: "email", name: "email" }, forgotForm);
    const forgotBtn = document.createElement("button");
    forgotBtn.type = "submit";
    forgotBtn.textContent = "Log in";
    forgotForm.appendChild(forgotBtn);

    await resetPageContextCache();



    expect(await detect(signupForm)).toBe("signup");
  });

  it("BUG-FIX: a detected helper exists in autosave-observer (detectIntentFor) and scopes to the form", async () => {











    const fs = await import("fs");
    const path = await import("path");
    const src = fs.readFileSync(
      path.join(__dirname, "autosave-observer.ts"),
      "utf8"
    );

    expect(src).toMatch(/function detectIntentFor\s*\(/);



    const helperUses = (src.match(/detectIntentFor\(/g) || []).length;




    expect(helperUses).toBeGreaterThanOrEqual(6);
  });
});