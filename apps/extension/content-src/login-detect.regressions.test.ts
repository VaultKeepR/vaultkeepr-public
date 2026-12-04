import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectFormIntent, enumerateLoginPairs, findLoginPairForAnchor, isLoginField, isTrulyVisible } from "./login-detect";
import { classifyFields, classifyFieldsLite, isFieldOptedOut } from "./autofill/field-model";
import { extractContext, FathomRuleset } from "./v3/detection/fathom";
import { DEFAULT_RULES } from "./v3/detection/rules";
import { applyRules } from "./v3/detection/website-rules";
import { detectCardField, findCardFormFields } from "./card-detect";
import { detectIdentityField, hasIdentityGroup } from "./identity-detect";
import { isTotpField, findTotpInput } from "./totp-detector";
import { buildFillScript } from "./autofill/fill-script";
import { analyzeFormContext } from "./form-context";
import { analyzePageContext } from "./page-context";
import { resetDeepQueryCacheForTest } from "./dom-query";
import { _resetPageContextCacheForTesting, computeConfidence } from "./scoring-engine";

// Only geometry is synthetic here. Native layout is covered by the scratch
// Chromium/Firefox replay; none of these tests supplies detector outputs.
beforeEach(() => {
  document.body.innerHTML = "";
  document.title = "";
  window.history.replaceState({}, "", "/");
  resetDeepQueryCacheForTest();
  _resetPageContextCacheForTesting();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 10, 120, 24));
  vi.stubGlobal("CSS", { escape: (text: string) => text.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`) });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const username = '<input id="u" type="text" name="username" autocomplete="username">';
const currentPassword = '<input id="p" name="password" type="password" autocomplete="current-password">';
const newPassword = '<input id="p" name="password" type="password" autocomplete="new-password">';
const loginButton = '<button type="submit">Log in</button>';
const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const form = (id = "f") => document.getElementById(id) as HTMLFormElement;
const predict = (el: Element) => new FathomRuleset().addAll(DEFAULT_RULES.slice()).predict(extractContext(el));

describe("C7 — website-rule roles outrank autocomplete tokens in pairing", () => {
  it("does not pair a credit-card-annotated field as a username because of autocomplete=username", () => {
    document.body.innerHTML = `<form id="f">
      <input id="cc" data-vk-type="CREDIT_CARD_NUMBER" name="cc-number" autocomplete="username" type="text">
      ${currentPassword}
    </form>`;
    const pairs = enumerateLoginPairs();
    expect(pairs.every(p => p.usernameInput !== input("cc"))).toBe(true);
  });
});

describe("C1 — submit controls are separate intent signals", () => {
  it.each([
    ['implicit Cancel', `${loginButton}<button>Cancel</button>`],
    ['input submit value', '<input type="submit" value="Log in">'],
  ])("keeps a new-password login with %s as login", (_name, controls) => {
    document.body.innerHTML = `<form id="f">${username}${newPassword}${controls}</form>`;
    expect(extractContext(input("p")).buttonTexts).toContain("log in");
    expect(predict(input("p")).type).toBe("login");
    expect(detectFormIntent(form())).toBe("login");
  });

  it("recognizes the signup submit independently of Cancel without new-password", () => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" type="password"><button>Create account</button><button>Cancel</button></form>`;
    expect(predict(input("p")).type).toBe("signup");
    expect(detectFormIntent(form())).toBe("signup");
  });

  it.each([classifyFields, classifyFieldsLite])("reconciles the password role with explicit login intent (%#)", (classify) => {
    document.body.innerHTML = `<form id="f">${username}${newPassword}${loginButton}<button>Cancel</button></form>`;
    expect(classify(form()).find((field) => field.el === input("p"))?.type).toBe("password-current");
    document.body.innerHTML = `<form id="f">${username}${newPassword}<button>Create account</button></form>`;
    expect(classify(form()).find((field) => field.el === input("p"))?.type).toBe("password-new");
  });
});

describe("C2 — pairs are local to each form and anchor", () => {
  it("keeps a username-only step when a different form has a password", () => {
    document.body.innerHTML = `<form id="primary">${username}<button>Next</button></form><form id="secondary"><input id="aux" type="password">${loginButton}</form>`;
    expect(enumerateLoginPairs().find((pair) => pair.usernameInput === input("u"))).toMatchObject({
      usernameInput: input("u"), passwordInput: null, form: form("primary"),
    });
    expect(findLoginPairForAnchor(input("u"))?.form).toBe(form("primary"));
  });

  it("never falls back from a noncredential anchor to a foreign form", () => {
    document.body.innerHTML = `<form id="primary"><input id="q" type="search"></form><form id="secondary">${username}${currentPassword}${loginButton}</form>`;
    expect(enumerateLoginPairs().filter((pair) => pair.passwordInput)).toHaveLength(1);
    expect(findLoginPairForAnchor(input("q"))).toBeNull();
  });

  it("never falls back from an unpaired formless anchor to a foreign form", () => {
    document.body.innerHTML = `<input id="q" type="search"><form id="secondary">${username}${currentPassword}${loginButton}</form>`;
    expect(findLoginPairForAnchor(input("q"))).toBeNull();
  });

  it("does not count independent current-password logins as a password change", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}${loginButton}</form><form id="second"><input type="password" autocomplete="current-password">${loginButton}</form>`;
    expect(detectFormIntent(form())).toBe("login");
    expect(detectFormIntent()).toBe("login");
  });

  it("abstains from a global intent when local forms disagree", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}${loginButton}</form><form id="second"><input type="password" autocomplete="new-password"><button>Create account</button></form>`;
    expect(detectFormIntent(form())).toBe("login");
    expect(detectFormIntent(form("second"))).toBe("signup");
    expect(detectFormIntent()).toBe("unknown");
  });

  it("lets explicit reset context precede the two-password signup heuristic", () => {
    document.title = "Reset password";
    window.history.replaceState({}, "", "/reset-password");
    document.body.innerHTML = `<form id="f">${newPassword}<input id="confirm" type="password" autocomplete="new-password"><button>Reset password</button><button>Cancel</button></form>`;
    expect(detectFormIntent(form())).toBe("changePassword");
    expect(classifyFields(form()).filter((field) => field.type === "password-new")).toHaveLength(2);
  });

  it("ignores adjacent executable script text as an intent vote", () => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" name="password" type="password"><button>Go</button></form><script>window.widgetLabel='Sign up';</script>`;
    expect(analyzeFormContext(form()).signals.some((signal) => signal.intent === "signup")).toBe(false);
    expect(detectFormIntent(form())).toBe("login");
  });

  it("does not borrow a sibling form's signup heading", () => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" name="password" type="password"><button>Go</button></form><form id="second"><h2>Create account</h2><input type="password" autocomplete="new-password"><button>Create account</button></form>`;
    expect(extractContext(input("p")).headings).not.toContain("create account");
    expect(analyzeFormContext(form()).intent).toBe("login");
    expect(detectFormIntent(form())).toBe("login");
    expect(detectFormIntent(form("second"))).toBe("signup");
  });

  it.each(["title", "url", "heading"])("reports password reset as changePassword, not login (%s)", (source) => {
    if (source === "title") document.title = "Reset password";
    if (source === "url") window.history.replaceState({}, "", "/reset-password");
    if (source === "heading") document.body.innerHTML = "<h1>Reset password</h1>";
    const result = analyzePageContext();
    expect(result.intent).toBe("changePassword");
    expect(result.signals.some((signal) => signal.intent === "changePassword")).toBe(true);
  });

  it.each([classifyFields, classifyFieldsLite])("classifies only the requested root, including structural passwords (%#)", (classify) => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}${loginButton}</form><form id="second"><input id="second-password" name="other" type="password" autocomplete="current-password"></form>`;
    expect(new Set(classify(form()).map((field) => field.el))).toEqual(new Set([input("u"), input("p")]));
  });

  it("does not borrow a new-password from another form to mark a confirmation field", () => {
    document.body.innerHTML = `<form id="f">${newPassword}<button>Create account</button></form><form id="second"><input id="second-password" type="password" placeholder="Confirm password">${loginButton}</form>`;
    expect(classifyFields().find((field) => field.el === input("second-password"))?.type).toBe("password-current");
  });
});

describe("C3 — canonical autocomplete tokens and native input types", () => {
  it.each([
    ['text', 'type="text"', 'section-login username webauthn'],
    ['implicit text', '', 'section-login username webauthn'],
    ['phone username', 'type="tel"', 'section-login username'],
  ])("enumerates and qualifies a valid username-only %s field", (_label, nativeType, autocomplete) => {
    document.body.innerHTML = `<form id="f"><input id="opaque" name="x" ${nativeType} autocomplete="${autocomplete}">${loginButton}</form>`;
    expect(enumerateLoginPairs()).toHaveLength(1);
    expect(findLoginPairForAnchor(input("opaque"))?.usernameInput).toBe(input("opaque"));
    expect(isLoginField(input("opaque"))).toBe(true);
    expect(classifyFields(form()).find((field) => field.el === input("opaque"))?.type).toBe("username");
  });

  it("uses the attribute when a native autocomplete getter returns empty", () => {
    document.body.innerHTML = `<form id="f"><input id="opaque" name="x" type="text" autocomplete="section-login username webauthn">${newPassword}${loginButton}</form>`;
    for (const el of [input("opaque"), input("p")]) Object.defineProperty(el, "autocomplete", { configurable: true, get: () => "" });
    expect(findLoginPairForAnchor(input("opaque"))?.passwordInput).toBe(input("p"));
    expect(isLoginField(input("opaque"))).toBe(true);
    expect(extractContext(input("p")).autocomplete).toBe("new-password");
    expect(classifyFields(form()).find((field) => field.el === input("p"))?.type).toBe("password-current");
  });

  it("gives composite and simple username tokens the same confidence even with stale caller hints", () => {
    const score = (autocomplete: string) => {
      document.body.innerHTML = `<form id="f"><input id="opaque" name="x" type="text" autocomplete="${autocomplete}">${loginButton}</form>`;
      return computeConfidence({ usernameInput: input("opaque"), passwordInput: null, form: form() }, 3, {
        formContext: analyzeFormContext(form()), pageContext: analyzePageContext(), totalPairs: 1,
        hasPassword: false, usernameByAutocomplete: false, proximityScore: 0,
      });
    };
    expect(score("section-login username webauthn").score).toBe(score("username").score);
  });

  it("does not substring-match unknown autocomplete tokens as credentials", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" type="text" autocomplete="x-username"><button>Go</button></form>';
    expect(isLoginField(input("opaque"))).toBe(false);
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(classifyFields(form())).toHaveLength(0);
  });

  it("shares token parsing for a current/new password structure when native getters are empty", () => {
    document.body.innerHTML = '<form id="f"><input id="p" name="x" type="password" autocomplete="section-settings current-password"><input id="fresh" name="y" type="password" autocomplete="section-settings new-password"></form>';
    for (const el of [input("p"), input("fresh")]) Object.defineProperty(el, "autocomplete", { configurable: true, get: () => "" });
    expect(analyzeFormContext(form()).intent).toBe("changePassword");
    expect(detectFormIntent(form())).toBe("changePassword");
    expect(classifyFields(form()).map((field) => field.type)).toEqual(["password-current", "password-new"]);
  });

  it("recognizes a revealed text password by its exact semantic token", () => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" name="x" type="text" autocomplete="section-login current-password">${loginButton}</form>`;
    expect(findLoginPairForAnchor(input("p"))?.passwordInput).toBe(input("p"));
    expect(detectFormIntent(form())).toBe("login");
    expect(classifyFields(form()).find((field) => field.el === input("p"))?.type).toBe("password-current");
  });

  it("does not treat an unknown token containing new-password as signup", () => {
    document.body.innerHTML = '<form id="f"><input id="p" name="x" type="password" autocomplete="x-new-password"><button>Go</button></form>';
    expect(predict(input("p")).type).toBe("unknown");
    expect(detectFormIntent(form())).toBe("login");
  });

  it("does not offer credential login on a newsletter's email step, even on a login page", () => {
    document.title = "Sign in";
    window.history.replaceState({}, "", "/login");
    document.body.innerHTML = '<form id="f"><h2>Newsletter</h2><input id="email" type="email" name="email" autocomplete="email"><button>Continue</button></form>';
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(isLoginField(input("email"))).toBe(false);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(computeConfidence({ usernameInput: input("email"), passwordInput: null, form: form() }, 3, {
      formContext: analyzeFormContext(form()), pageContext: analyzePageContext(), totalPairs: 0,
      hasPassword: false, usernameByAutocomplete: true, proximityScore: 0,
    }).score).toBe(0);
  });
});

describe("C4 — composed visibility and a shared eligibility contract", () => {
  it.each(['style="opacity:0"', 'inert', 'aria-hidden="true"', 'hidden'])("rejects a login under an excluded ancestor (%s)", (attribute) => {
    document.body.innerHTML = `<form id="f" ${attribute}>${username}${currentPassword}${loginButton}</form>`;
    expect(isTrulyVisible(input("p"))).toBe(false);
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(classifyFields(form())).toHaveLength(0);
    expect(classifyFieldsLite(form())).toHaveLength(0);
  });

  it("checks opacity and inert through an open shadow host", () => {
    document.body.innerHTML = '<form id="f"><x-fields id="host" inert style="opacity:0"></x-fields></form>';
    const shadow = document.getElementById("host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = '<input id="inner" type="password" autocomplete="current-password">';
    const password = shadow.querySelector<HTMLInputElement>("input")!;
    expect(isTrulyVisible(password)).toBe(false);
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(classifyFields().some((field) => field.el === password)).toBe(false);
  });

  it("keeps only the first summary branch visible in a closed details", () => {
    document.body.innerHTML = `<form id="f"><details><summary>${currentPassword}</summary><summary><input id="second-summary" type="password"></summary><input id="closed-content" type="password"></details>${loginButton}</form>`;
    expect(isTrulyVisible(input("p"))).toBe(true);
    expect(isTrulyVisible(input("second-summary"))).toBe(false);
    expect(isTrulyVisible(input("closed-content"))).toBe(false);
    expect(enumerateLoginPairs().map((pair) => pair.passwordInput)).toEqual([input("p")]);
    expect(detectFormIntent(form())).toBe("login");
  });

  it.each(["data-vaultkeepr-ignore", "data-lpignore", "data-1p-ignore", "data-bwignore", "data-protonpass-ignore"])("respects opt-out on the local form at every detection seam (%s)", (attribute) => {
    document.body.innerHTML = `<form id="f" ${attribute}>${username}${currentPassword}${loginButton}</form>`;
    expect(isFieldOptedOut(input("p"))).toBe(true);
    expect(isLoginField(input("p"))).toBe(false);
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(findLoginPairForAnchor(input("p"))).toBeNull();
    expect(detectFormIntent(form())).toBe("unknown");
    expect(classifyFields(form())).toHaveLength(0);
    expect(classifyFieldsLite(form())).toHaveLength(0);
  });

  it("keeps opt-out ancestors above the form and through a shadow root", () => {
    document.body.innerHTML = `<div data-vaultkeepr-ignore><form id="f">${username}${currentPassword}${loginButton}<x-fields id="host"></x-fields></form></div>`;
    const shadow = document.getElementById("host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = '<input type="password" autocomplete="current-password">';
    expect(isFieldOptedOut(input("p"))).toBe(true);
    expect(isFieldOptedOut(shadow.querySelector("input")!)).toBe(true);
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(classifyFields()).toHaveLength(0);
  });

  it("does not let a visible honeypot vote signup or reenter via fallback", () => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" name="password" type="password">${loginButton}<input id="trap" name="honeypot" type="password" autocomplete="new-password"></form>`;
    expect(enumerateLoginPairs().map((pair) => pair.passwordInput)).toEqual([input("p")]);
    expect(detectFormIntent(form())).toBe("login");
    expect(extractContext(input("p")).passwordCount).toBe(1);
    expect(analyzeFormContext(form()).signals.some((signal) => signal.intent === "signup")).toBe(false);
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify(form()).some((field) => field.el === input("trap"))).toBe(false);
  });

  it.each(["readonly", "disabled"])("does not qualify an unavailable password (%s)", (attribute) => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" name="password" type="password" autocomplete="current-password" ${attribute}>${loginButton}</form>`;
    expect(isLoginField(input("p"))).toBe(false);
    expect(enumerateLoginPairs().some((pair) => pair.passwordInput === input("p"))).toBe(false);
    expect(detectFormIntent(form())).toBe("unknown");
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify(form()).some((field) => field.el === input("p"))).toBe(false);
  });

  it("does not score a stale pair containing an excluded password as usable", () => {
    document.body.innerHTML = `<form id="f" data-vaultkeepr-ignore>${username}${currentPassword}${loginButton}</form>`;
    expect(computeConfidence({ usernameInput: input("u"), passwordInput: input("p"), form: form() }, 1, {
      formContext: { intent: "login", confidence: 100, signals: [] },
      pageContext: { intent: "login", confidence: 100, signals: [] }, totalPairs: 1,
      hasPassword: true, usernameByAutocomplete: true, proximityScore: 15,
    }).score).toBe(0);
  });

  it("excludes hidden heading and surrounding text from a visible form's intent", () => {
    document.body.innerHTML = `<form id="f">${username}<input id="p" type="password" name="password"><h2 hidden>Create account</h2><button>Go</button></form><p style="opacity:0">Sign up</p>`;
    expect(extractContext(input("p")).headings).toBe("");
    expect(analyzeFormContext(form()).intent).toBe("login");
    expect(detectFormIntent(form())).toBe("login");
  });

  it("does not let a hidden newsletter heading veto a visible username step", () => {
    document.body.innerHTML = `<form id="f"><h2 hidden>Newsletter</h2><input id="email" name="email" type="email">${loginButton}</form>`;
    expect(enumerateLoginPairs().map((pair) => pair.usernameInput)).toEqual([input("email")]);
    expect(isLoginField(input("email"))).toBe(true);
  });
});

describe("C5 — site rules have one effective downstream contract", () => {
  it("uses an included opaque username with autocomplete=off in intent, enumeration and both models", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="off"><button>Next</button></form>';
    applyRules({ include: [{ selector: "#f", formType: "LOGIN", fields: [{ selector: "#opaque", fieldType: "USERNAME" }] }] }, document);
    expect(input("opaque").getAttribute("data-vk-type")).toBe("USERNAME");
    expect(enumerateLoginPairs().map((pair) => pair.usernameInput)).toEqual([input("opaque")]);
    expect(isLoginField(input("opaque"))).toBe(true);
    expect(detectFormIntent(form())).toBe("login");
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify(form()).find((field) => field.el === input("opaque"))?.type).toBe("username");
  });

  it("applies an excluded form to all detection seams, with exclusion winning an include", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}${loginButton}</form>`;
    applyRules({ include: [{ selector: "#f", formType: "LOGIN" }], exclude: ["#f"] }, document);
    expect(form().getAttribute("data-vk-skip")).toBe("1");
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(isLoginField(input("p"))).toBe(false);
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify(form())).toHaveLength(0);
  });

  it("keeps an input exclusion local instead of disabling its entire login form", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}<input id="captcha" name="captcha">${loginButton}</form>`;
    applyRules({ exclude: ["#captcha"] }, document);
    expect(input("captcha").getAttribute("data-vk-skip")).toBe("1");
    expect(form().hasAttribute("data-vk-skip")).toBe(false);
    expect(enumerateLoginPairs().filter((pair) => pair.passwordInput)).toHaveLength(1);
    expect(detectFormIntent(form())).toBe("login");
  });

  it("does not let an include bypass opt-out or invisibility", () => {
    document.body.innerHTML = '<form id="f" data-vaultkeepr-ignore><input id="opaque" name="x" autocomplete="off"><button>Next</button></form>';
    applyRules({ include: [{ selector: "#f", formType: "LOGIN", fields: [{ selector: "#opaque", fieldType: "USERNAME" }] }] }, document);
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(classifyFields()).toHaveLength(0);
  });

  it("treats a NOOP form annotation as abstention rather than a credential hint", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}${loginButton}</form>`;
    applyRules({ include: [{ selector: "#f", formType: "NOOP" }] }, document);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(classifyFields()).toHaveLength(0);
  });

  it("keeps an explicitly UNKNOWN field out of credential qualification", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}${loginButton}</form>`;
    applyRules({ include: [{ selector: "#f", formType: "LOGIN", fields: [{ selector: "#p", fieldType: "UNKNOWN" }] }] }, document);
    expect(enumerateLoginPairs().some((pair) => pair.passwordInput)).toBe(false);
    expect(isLoginField(input("p"))).toBe(false);
    expect(classifyFields().some((field) => field.el === input("p"))).toBe(false);
  });

  it("does not use an included form's intent when its only target is invisible", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" style="display:none"></form>';
    applyRules({ include: [{ selector: "#f", formType: "LOGIN", fields: [{ selector: "#opaque", fieldType: "USERNAME" }] }] }, document);
    expect(detectFormIntent(form())).toBe("unknown");
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(classifyFields()).toHaveLength(0);
  });

  it("uses the same real fields, form context and groups in an open shadow signup", () => {
    document.body.innerHTML = '<form id="f"><x-fields id="host"></x-fields><button>Create account</button></form>';
    const shadow = document.getElementById("host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = `${username}${newPassword}`;
    const user = shadow.querySelector<HTMLInputElement>("#u")!;
    const password = shadow.querySelector<HTMLInputElement>("#p")!;
    expect(findLoginPairForAnchor(password)).toMatchObject({ usernameInput: user, passwordInput: password, form: form() });
    expect(extractContext(password).passwordCount).toBe(1);
    expect(extractContext(password).buttonTexts).toBe("create account");
    expect(detectFormIntent(form())).toBe("signup");
    expect(detectFormIntent(password)).toBe("signup");
    for (const classify of [classifyFields, classifyFieldsLite]) {
      const fields = classify(form());
      expect(new Set(fields.map((field) => field.el))).toEqual(new Set([user, password]));
      expect(fields.every((field) => field.groupKey.startsWith("f::"))).toBe(true);
    }
  });

  it("does not double-count a semantic host and its accessible password", () => {
    document.body.innerHTML = `<form id="f"><x-fields id="host" type="password" autocomplete="current-password"></x-fields>${loginButton}</form>`;
    const shadow = document.getElementById("host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = currentPassword;
    const password = shadow.querySelector<HTMLInputElement>("input")!;
    expect(extractContext(password).passwordCount).toBe(1);
    expect(detectFormIntent(form())).toBe("login");
    expect(enumerateLoginPairs().filter((pair) => pair.passwordInput)).toHaveLength(1);
  });

  it("applies include fields to a matched open shadow host as a root", () => {
    document.body.innerHTML = '<x-fields id="host"></x-fields>';
    const host = document.getElementById("host")!;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = '<input id="opaque" name="x" autocomplete="off">';
    const user = shadow.querySelector<HTMLInputElement>("input")!;
    applyRules({ include: [{ selector: "#host", formType: "LOGIN", fields: [{ selector: "#opaque", fieldType: "USERNAME" }] }] }, document);
    expect(user.getAttribute("data-vk-type")).toBe("USERNAME");
    expect(findLoginPairForAnchor(user)?.usernameInput).toBe(user);
    expect(detectFormIntent(host)).toBe("login");
    expect(detectFormIntent()).toBe("login");
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify(host).map((field) => field.el)).toEqual([user]);
  });

  it("uses an explicit card field rule without also offering a username pair", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="username"></form>';
    applyRules({ include: [{ selector: "#f", formType: "CREDIT_CARD", fields: [{ selector: "#opaque", fieldType: "CREDIT_CARD_NUMBER" }] }] }, document);
    expect(detectCardField(input("opaque"))).toBe("number");
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(detectFormIntent(form())).toBe("checkout");
    expect(classifyFields().find((field) => field.el === input("opaque"))?.type).toBe("card-number");
  });

  it("uses an explicit OTP field rule consistently in the dedicated route and models", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="off"></form>';
    applyRules({ include: [{ selector: "#f", formType: "OTP", fields: [{ selector: "#opaque", fieldType: "OTP" }] }] }, document);
    expect(isTotpField(input("opaque"))).toBe(true);
    expect(findTotpInput()).toBe(input("opaque"));
    expect(enumerateLoginPairs()).toHaveLength(0);
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify().find((field) => field.el === input("opaque"))?.type).toBe("totp");
  });

  it("does not route excluded fields around the shared qualification via card, identity or OTP", () => {
    document.body.innerHTML = '<form id="f"><input id="card" autocomplete="cc-number"><input id="person" autocomplete="given-name"><input id="otp" name="otp" autocomplete="one-time-code"></form>';
    applyRules({ exclude: ["#f"] }, document);
    expect(detectCardField(input("card"))).toBeNull();
    expect(detectIdentityField(input("person"))).toBeNull();
    expect(isTotpField(input("otp"))).toBe(false);
    expect(findTotpInput()).toBeNull();
    expect(classifyFields()).toHaveLength(0);
  });

  it("reads canonical identity autocomplete tokens rather than the native getter", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="section-profile given-name"></form>';
    Object.defineProperty(input("opaque"), "autocomplete", { configurable: true, get: () => "" });
    expect(detectIdentityField(input("opaque"))).toBe("firstName");
  });

  it("carries a declared LOGIN form and USERNAME role into opening confidence", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="off"><button>Go</button></form>';
    applyRules({ include: [{ selector: "#f", formType: "LOGIN", fields: [{ selector: "#opaque", fieldType: "USERNAME" }] }] }, document);
    const context = analyzeFormContext(form());
    expect(context.intent).toBe("login");
    expect(computeConfidence({ usernameInput: input("opaque"), passwordInput: null, form: form() }, 3, {
      formContext: context, pageContext: analyzePageContext(), totalPairs: 1,
      hasPassword: false, usernameByAutocomplete: false, proximityScore: 0,
    }).score).toBeGreaterThanOrEqual(60);
  });
});

describe("C6 — authentication and noncredential field types stay distinct", () => {
  it.each(["text", "tel", "password"])("classifies one-time-code as TOTP rather than any password role (%s)", (type) => {
    document.body.innerHTML = `<form id="f"><input id="otp" name="otp" type="${type}" autocomplete="section-auth one-time-code" inputmode="numeric"><button>Verify</button></form>`;
    Object.defineProperty(input("otp"), "autocomplete", { configurable: true, get: () => "" });
    expect(isTotpField(input("otp"))).toBe(true);
    for (const classify of [classifyFields, classifyFieldsLite]) {
      const fields = classify(form());
      expect(fields.find((field) => field.el === input("otp"))?.type).toBe("totp");
      expect(buildFillScript(fields, { password: "SYNTHETIC_OLD", newPassword: "SYNTHETIC_NEW" }).some((action) => action.type === "fill" && action.el === input("otp"))).toBe(false);
    }
    expect(enumerateLoginPairs()).toHaveLength(0);
    expect(extractContext(input("otp")).passwordCount).toBe(0);
  });

  it("chooses a qualified OTP in an open root after a hidden or excluded OTP", () => {
    document.body.innerHTML = '<form id="f"><input id="hidden-otp" name="otp" autocomplete="one-time-code" style="display:none"><input id="excluded-otp" name="otp" autocomplete="one-time-code" data-vaultkeepr-ignore><x-fields id="host"></x-fields></form>';
    const shadow = document.getElementById("host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = '<input id="otp" name="x" autocomplete="one-time-code">';
    expect(findTotpInput(form())).toBe(shadow.querySelector("input"));
  });

  it.each(["transaction-amount", "transaction-currency"])("does not reinterpret a transaction token as an identity address (%s)", (autocomplete) => {
    document.body.innerHTML = `<form id="f"><input id="amount" name="address" autocomplete="${autocomplete}"><button>Pay</button></form>`;
    expect(detectIdentityField(input("amount"))).toBeNull();
    expect(detectCardField(input("amount"))).toBeNull();
    expect(isLoginField(input("amount"))).toBe(false);
    for (const classify of [classifyFields, classifyFieldsLite]) expect(classify(form())).toHaveLength(0);
  });

  it("requires local banking context for a generic expiry-date and never borrows another form", () => {
    document.body.innerHTML = `<form id="f">${username}${currentPassword}<input id="expiry" name="expiry-date">${loginButton}</form><form id="bank"><input autocomplete="cc-number"></form>`;
    expect(detectCardField(input("expiry"))).toBeNull();
    expect(classifyFields(form()).some((field) => field.type === "card-expiry")).toBe(false);
    expect(detectFormIntent(form())).toBe("login");
    form().insertAdjacentHTML("beforeend", '<input autocomplete="cc-number">');
    expect(detectCardField(input("expiry"))).toBe("expiry");
  });

  it("does not use a hidden banking neighbour as expiry context", () => {
    document.body.innerHTML = '<form id="f"><input id="expiry" name="expiry-date"><input autocomplete="cc-number" style="display:none"></form>';
    expect(detectCardField(input("expiry"))).toBeNull();
  });

  it("lets canonical card tokens work without a separate banking neighbour or a native getter", () => {
    document.body.innerHTML = '<form id="f"><input id="expiry" name="x" autocomplete="section-pay billing cc-exp-month"></form>';
    Object.defineProperty(input("expiry"), "autocomplete", { configurable: true, get: () => "" });
    expect(detectCardField(input("expiry"))).toBe("expiryMonth");
  });

  it("does not reinterpret one-time-code as a CVV because its name says security-code", () => {
    document.body.innerHTML = '<form id="f"><input id="otp" name="security-code" autocomplete="one-time-code"></form>';
    expect(detectCardField(input("otp"))).toBeNull();
    expect(isTotpField(input("otp"))).toBe(true);
  });

  it("does not let a fuzzy OTP hint override an explicit identity token", () => {
    document.body.innerHTML = '<form id="f"><input id="otp" name="otp" autocomplete="given-name"></form>';
    expect(isTotpField(input("otp"))).toBe(false);
    expect(detectIdentityField(input("otp"))).toBe("firstName");
  });

  it.each([classifyFields, classifyFieldsLite])("keeps distinct DOM passwords with identical attributes across forms (%#)", (classify) => {
    document.body.innerHTML = '<form name="auth"><input name="password" type="password" autocomplete="current-password"></form><form name="auth"><input name="password" type="password" autocomplete="current-password"></form>';
    const passwords = Array.from(document.querySelectorAll("input"));
    const fields = classify();
    expect(new Set(fields.map((field) => field.el))).toEqual(new Set(passwords));
    expect(fields).toHaveLength(2);
    expect(new Set(fields.map((field) => field.groupKey)).size).toBe(2);
    expect(classify().map((field) => field.groupKey)).toEqual(fields.map((field) => field.groupKey));
  });

  it("deduplicates only repeated visits to one DOM element, not repeated attributes in a form", () => {
    document.body.innerHTML = '<form id="f"><input name="password" type="password" autocomplete="new-password"><input name="password" type="password" autocomplete="new-password"><button>Create account</button></form>';
    const passwords = Array.from(document.querySelectorAll("input"));
    for (const classify of [classifyFields, classifyFieldsLite]) {
      const fields = classify(form());
      expect(fields).toHaveLength(2);
      expect(new Set(fields.map((field) => field.el))).toEqual(new Set(passwords));
      expect(new Set(fields.map((field) => field.groupKey)).size).toBe(1);
    }
  });

  it("does not merge card forms that share the same name", () => {
    document.body.innerHTML = '<form name="payment"><input name="card" autocomplete="cc-number"></form><form name="payment"><input name="card" autocomplete="cc-number"></form>';
    expect(findCardFormFields().size).toBe(2);
  });

  it("does not pool identity fields across DOM forms sharing a name", () => {
    document.body.innerHTML = '<form name="profile"><input id="first" autocomplete="given-name"><input autocomplete="family-name"></form><form name="profile"><input autocomplete="street-address"></form>';
    expect(hasIdentityGroup(input("first"))).toBe(false);
  });

  it("keeps canonical card-holder confidence when the native getter is empty", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="cc-full-name"></form>';
    Object.defineProperty(input("opaque"), "autocomplete", { configurable: true, get: () => "" });
    expect(classifyFields().find((field) => field.el === input("opaque"))).toMatchObject({ type: "card-holder", confidence: 100, source: "autocomplete" });
  });

  it("does not reinterpret an explicit bank-account attribute as a numeric card when its getter is empty", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="bank-account" maxlength="16" inputmode="numeric"></form>';
    Object.defineProperty(input("opaque"), "autocomplete", { configurable: true, get: () => "" });
    expect(detectCardField(input("opaque"))).toBeNull();
    expect(classifyFields().find((field) => field.el === input("opaque"))?.type).toBe("identity-bankAccount");
  });

  it("does not substring-match an unknown autocomplete token as an identity name", () => {
    document.body.innerHTML = '<form id="f"><input id="opaque" name="x" autocomplete="x-given-name"></form>';
    expect(detectIdentityField(input("opaque"))).toBeNull();
    expect(classifyFields()).toHaveLength(0);
  });

  it("uses visible form vocabulary for a generic OTP inside an open root", () => {
    document.body.innerHTML = '<form id="f"><x-fields id="host"></x-fields></form>';
    const shadow = document.getElementById("host")!.attachShadow({ mode: "open" });
    shadow.innerHTML = '<h2>Verification code</h2><input name="x" inputmode="numeric" maxlength="6">';
    const otp = shadow.querySelector<HTMLInputElement>("input")!;
    expect(isTotpField(otp)).toBe(true);
    expect(findTotpInput(form())).toBe(otp);
  });
});
