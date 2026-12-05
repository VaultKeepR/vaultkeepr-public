









import { describe, it, expect, vi } from "vitest";
import {
  FathomRuleset,
  asciiNormalize,
  extractContext,
  rule,
  withMaxExecutionTime,
  type FathomContext,
  type FormIntent } from
"./fathom";
import { DEFAULT_RULES, TOTAL_RULES } from "./rules";
import {
  validateAgainstTrainingSet,
  formatReport,
  exampleToContext,
  type TrainingSet } from
"./validate";
import trainingSetJson from "./training-set.json";

const trainingSet = trainingSetJson as TrainingSet;

const ACCURACY_THRESHOLD = 0.9;
const REGRESSION_THRESHOLD = 0.0;

describe("Mini-Fathom — unit", () => {
  it("asciiNormalize lowercases and strips diacritics", () => {
    expect(asciiNormalize("Créer un compte")).toBe("creer un compte");
    expect(asciiNormalize("S'identifier")).toBe("s'identifier");
    expect(asciiNormalize("Réinitialiser le mot de passe")).toBe(
      "reinitialiser le mot de passe"
    );
    expect(asciiNormalize("Anmelden")).toBe("anmelden");
    expect(asciiNormalize("Hello WORLD")).toBe("hello world");
    expect(asciiNormalize("")).toBe("");
  });

  it("rule() creates a frozen rule with the given properties", () => {
    const r = rule("login", (ctx) => true, 5, "test-rule");
    expect(r.type).toBe("login");
    expect(r.weight).toBe(5);
    expect(r.name).toBe("test-rule");
    expect(r.when({} as FathomContext)).toBe(true);
    expect(Object.isFrozen(r)).toBe(true);
  });

  it("rule() rejects non-positive weights", () => {
    expect(() => rule("login", () => true, 0)).toThrow();
    expect(() => rule("login", () => true, -1)).toThrow();
  });

  it("FathomRuleset.predict returns 'unknown' for empty ruleset", () => {
    const rs = new FathomRuleset();
    const pred = rs.predict({} as FathomContext);
    expect(pred.type).toBe("unknown");
    expect(pred.confidence).toBe(0);
    expect(pred.scores).toEqual([]);
  });

  it("FathomRuleset.predict returns the matching type when one rule matches", () => {
    const rs = new FathomRuleset().add(
      rule("login", (ctx) => /sign\s*in/i.test(ctx.buttonTexts), 5, "login-test")
    );
    const pred = rs.predict({
      buttonTexts: "Sign in"
    } as FathomContext);
    expect(pred.type).toBe("login");
    expect(pred.confidence).toBe(100);
    expect(pred.rulesHit.length).toBe(1);
  });

  it("FathomRuleset.predict uses tie-breaking priority", () => {


    const rs = new FathomRuleset().
    add(rule("signup", () => true, 5, "signup")).
    add(rule("login", () => true, 5, "login"));
    const pred = rs.predict({} as FathomContext);
    expect(pred.type).toBe("login");
  });

  it("FathomRuleset.predict isolates faulty predicates", () => {
    const rs = new FathomRuleset().
    add(rule("login", () => true, 10, "good")).
    add(
      rule(
        "signup",
        () => {
          throw new Error("boom");
        },
        100,
        "bad"
      )
    );


    const pred = rs.predict({} as FathomContext);
    expect(pred.type).toBe("login");
  });
});

describe("Mini-Fathom — ruleset sanity", () => {
  it("DEFAULT_RULES contains at least one rule per type", () => {
    const byType = new Map<FormIntent, number>();
    for (const r of DEFAULT_RULES) {
      byType.set(r.type, (byType.get(r.type) ?? 0) + 1);
    }
    for (const t of [
    "login",
    "signup",
    "changePassword",
    "checkout",
    "identity"] as
    FormIntent[]) {
      expect(byType.get(t) ?? 0).toBeGreaterThan(0);
    }
  });

  it("TOTAL_RULES matches DEFAULT_RULES.length", () => {
    expect(TOTAL_RULES).toBe(DEFAULT_RULES.length);
  });

  it("Every rule has a non-empty name and positive weight", () => {
    for (const r of DEFAULT_RULES) {
      expect(r.name.length).toBeGreaterThan(0);
      expect(r.weight).toBeGreaterThan(0);
      expect(typeof r.when).toBe("function");
    }
  });
});

describe("Mini-Fathom — example → context", () => {
  it("exampleToContext counts passwords and text fields correctly", () => {
    const ex = {
      name: "test",
      url: "https://x.com/login",
      title: "Login",
      headings: ["Login"],
      buttonText: "Sign in",
      fields: [
      { name: "u", type: "email" },
      { name: "p", type: "password" }],

      rememberMe: false,
      expectedIntent: "login" as FormIntent
    };
    const ctx = exampleToContext(ex);
    expect(ctx.passwordCount).toBe(1);
    expect(ctx.textFieldCount).toBe(1);
    expect(ctx.hasRememberMe).toBe(false);
    expect(ctx.buttonTexts).toBe("sign in");
    expect(ctx.pageTitle).toBe("login");
    expect(ctx.pageUrl).toBe("https://x.com/login");
  });

  it("exampleToContext normalizes diacritics in headings/buttonText", () => {
    const ex = {
      name: "fr",
      url: "https://x.fr/inscription",
      title: "Créer un compte",
      headings: ["Créer un compte"],
      buttonText: "Créer mon compte",
      fields: [],
      rememberMe: false,
      expectedIntent: "signup" as FormIntent
    };
    const ctx = exampleToContext(ex);
    expect(ctx.headings).toBe("creer un compte");
    expect(ctx.buttonTexts).toBe("creer mon compte");
    expect(ctx.pageTitle).toBe("creer un compte");
  });
});

describe("Mini-Fathom — training set validation", () => {
  it("accuracy on the training set meets the threshold", () => {
    const report = validateAgainstTrainingSet(DEFAULT_RULES, trainingSet);

    if (report.accuracy < 1.0 || report.misclassifications.length > 0) {

      console.log(formatReport(report));
    }
    expect(report.accuracy).toBeGreaterThanOrEqual(ACCURACY_THRESHOLD);
  });

  it("login examples classify correctly", () => {
    const loginEx = trainingSet.examples.filter(
      (e) => e.expectedIntent === "login"
    );
    expect(loginEx.length).toBeGreaterThan(0);
    const rs = new FathomRuleset().addAll(DEFAULT_RULES.slice());
    let correct = 0;
    for (const ex of loginEx) {
      const pred = rs.predict(exampleToContext(ex));
      if (pred.type === "login") correct++;
    }
    expect(correct / loginEx.length).toBeGreaterThanOrEqual(0.9);
  });

  it("signup examples classify correctly", () => {
    const signupEx = trainingSet.examples.filter(
      (e) => e.expectedIntent === "signup"
    );
    expect(signupEx.length).toBeGreaterThan(0);
    const rs = new FathomRuleset().addAll(DEFAULT_RULES.slice());
    let correct = 0;
    for (const ex of signupEx) {
      const pred = rs.predict(exampleToContext(ex));
      if (pred.type === "signup") correct++;
    }
    expect(correct / signupEx.length).toBeGreaterThanOrEqual(0.9);
  });

  it("checkout examples classify correctly", () => {
    const ex = trainingSet.examples.filter(
      (e) => e.expectedIntent === "checkout"
    );
    expect(ex.length).toBeGreaterThan(0);
    const rs = new FathomRuleset().addAll(DEFAULT_RULES.slice());
    let correct = 0;
    for (const e of ex) {
      const pred = rs.predict(exampleToContext(e));
      if (pred.type === "checkout") correct++;
    }
    expect(correct / ex.length).toBeGreaterThanOrEqual(0.9);
  });

  it("changePassword examples classify correctly", () => {
    const ex = trainingSet.examples.filter(
      (e) => e.expectedIntent === "changePassword"
    );
    expect(ex.length).toBeGreaterThan(0);
    const rs = new FathomRuleset().addAll(DEFAULT_RULES.slice());
    let correct = 0;
    for (const e of ex) {
      const pred = rs.predict(exampleToContext(e));
      if (pred.type === "changePassword") correct++;else
      {

        console.log(
          `[changePassword FAIL] ${e.name} → predicted ${pred.type} (${pred.confidence}%), rules: ${pred.rulesHit.map((r) => r.name).join(", ")}`
        );
      }
    }
    expect(correct / ex.length).toBeGreaterThanOrEqual(0.9);
  });
});

describe("Mini-Fathom — extractContext safety", () => {
  it("returns sane defaults for null input", () => {
    const ctx = extractContext(null);
    expect(ctx.type).toBe("");
    expect(ctx.passwordCount).toBe(0);
    expect(ctx.textFieldCount).toBe(0);
  });

  it("returns sane defaults for an element with no form", () => {
    if (typeof document === "undefined") return;
    const el = document.createElement("input");
    el.type = "text";
    const ctx = extractContext(el);
    expect(ctx.type).toBe("text");
  });
});

describe("Mini-Fathom — withMaxExecutionTime (Phase 10)", () => {
  it("returns the function result when within budget", () => {
    const result = withMaxExecutionTime(
      () => 42,
      { maxTimeMs: 50, fallback: -1 }
    );
    expect(result).toBe(42);
  });

  it("returns the fallback when the function throws", () => {
    const result = withMaxExecutionTime(
      () => {
        throw new Error("boom");
      },
      { maxTimeMs: 50, fallback: "fb" }
    );
    expect(result).toBe("fb");
  });

  it("passes a shouldAbort predicate that flips after the deadline", () => {

    const realNow = performance.now.bind(performance);
    let calls = 0;
    vi.spyOn(performance, "now").mockImplementation(() => {
      calls += 1;
      return calls === 1 ? 0 : 1000;
    });
    try {
      const result = withMaxExecutionTime(
        (shouldAbort) => shouldAbort() ? "aborted" : "ok",
        { maxTimeMs: 50, fallback: "fb" }
      );
      expect(result).toBe("aborted");
    } finally {
      performance.now = realNow;
    }
  });

  it("hard-kill timer is cleared on success (no late throw)", async () => {
    const result = withMaxExecutionTime(
      () => "done",
      { maxTimeMs: 50, hardKillMs: 10, fallback: "fb" }
    );
    expect(result).toBe("done");

    await new Promise((r) => setTimeout(r, 20));
  });
});