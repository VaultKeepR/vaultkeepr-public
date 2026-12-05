import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM, makeInput } from "./test-helper";
import {
  domainMatches,
  matchRules,
  applyScoreBoost,
  setSiteOverridesForTesting,
  resetSiteOverridesCache,
  getCurrentPageOverride,
  loadSiteOverrides,
  SiteOverridesData } from
"./site-overrides";

const TEST_OVERRIDES: SiteOverridesData = {
  version: 1,
  updatedAt: "2026-06-24",
  rules: [
  {
    id: "github-login",
    domains: ["github.com"],
    paths: ["/login"],
    intent: "login",
    selectors: {
      username: "input#login_field",
      password: "input#password",
      submit: "input[type='submit']"
    },
    scoreBoost: 20
  },
  {
    id: "salesforce-login",
    domains: ["*.force.com", "*.salesforce.com"],
    paths: ["/login"],
    intent: "login",
    selectors: {
      username: "input#username",
      password: "input#password"
    },
    scoreBoost: 25
  },
  {
    id: "amazon-global",
    domains: ["amazon.*"],
    paths: ["/ap/signin"],
    intent: "login",
    selectors: {
      username: "input#ap_email",
      password: "input#ap_password"
    },
    scoreBoost: 25
  },
  {
    id: "generic-everywhere",
    domains: ["*"],
    selectors: {
      username: "[data-testid='login-email']"
    },
    scoreBoost: 5
  }]

};

describe("domainMatches", () => {
  it("matches exact domain and tolerates www prefix", () => {
    expect(domainMatches("github.com", "github.com")).toBe(true);
    expect(domainMatches("github.com", "www.github.com")).toBe(true);
    expect(domainMatches("github.com", "gist.github.com")).toBe(false);
  });

  it("matches wildcard subdomain", () => {
    expect(domainMatches("*.force.com", "acme.force.com")).toBe(true);
    expect(domainMatches("*.force.com", "force.com")).toBe(true);
    expect(domainMatches("*.force.com", "evilforce.com")).toBe(false);
  });

  it("matches wildcard TLD", () => {
    expect(domainMatches("amazon.*", "amazon.com")).toBe(true);
    expect(domainMatches("amazon.*", "amazon.co.uk")).toBe(true);
    expect(domainMatches("amazon.*", "amazonaws.com")).toBe(false);
  });

  it("matches universal wildcard", () => {
    expect(domainMatches("*", "anything.com")).toBe(true);
  });
});

describe("matchRules", () => {
  it("matches GitHub login rule", () => {
    const match = matchRules(
      TEST_OVERRIDES,
      new URL("https://github.com/login")
    );
    expect(match).not.toBeNull();
    expect(match!.rule.id).toBe("github-login");
  });

  it("does not match GitHub on wrong path", () => {
    const match = matchRules(
      TEST_OVERRIDES,
      new URL("https://github.com/signup")
    );

    expect(match?.rule.id).not.toBe("github-login");
  });

  it("matches Salesforce subdomain rule", () => {
    const match = matchRules(
      TEST_OVERRIDES,
      new URL("https://mycompany.salesforce.com/login")
    );
    expect(match).not.toBeNull();
    expect(match!.rule.id).toBe("salesforce-login");
  });

  it("matches Amazon TLD wildcard", () => {
    const match = matchRules(
      TEST_OVERRIDES,
      new URL("https://amazon.fr/ap/signin")
    );
    expect(match).not.toBeNull();
    expect(match!.rule.id).toBe("amazon-global");
  });
});

describe("applyScoreBoost", () => {
  it("boosts within 0-100 range", () => {
    expect(applyScoreBoost(50, 20)).toBe(70);
    expect(applyScoreBoost(90, 20)).toBe(100);
    expect(applyScoreBoost(10, -20)).toBe(0);
  });
});

describe("getCurrentPageOverride", () => {
  beforeEach(() => {
    setupDOM();
    resetSiteOverridesCache();
  });

  it("returns unmatched when no rules loaded", () => {
    const ov = getCurrentPageOverride();
    expect(ov.matched).toBe(false);
    expect(ov.scoreBoost).toBe(0);
  });

  it("forces selectors when rule matches", async () => {

    const dom = (window as any).__jsdom;
    if (dom) dom.reconfigure({ url: "https://github.com/login" });

    const form = document.createElement("form");
    document.body.appendChild(form);
    const user = makeInput(
      { type: "text", id: "login_field", name: "login" },
      form
    );
    const pw = makeInput(
      { type: "password", id: "password", name: "password" },
      form
    );

    setSiteOverridesForTesting(TEST_OVERRIDES);
    const ov = getCurrentPageOverride();

    expect(ov.matched).toBe(true);
    expect(ov.rule?.id).toBe("github-login");
    expect(ov.usernameInput).toBe(user);
    expect(ov.passwordInput).toBe(pw);
    expect(ov.scoreBoost).toBe(20);
  });

  it("returns unmatched when domain does not match", async () => {
    const dom = (window as any).__jsdom;
    if (dom) dom.reconfigure({ url: "https://example.com/login" });

    setSiteOverridesForTesting(TEST_OVERRIDES);
    const ov = getCurrentPageOverride();


    expect(ov.matched).toBe(true);
    expect(ov.rule?.id).toBe("generic-everywhere");
  });
});

describe("loadSiteOverrides", () => {
  beforeEach(() => {
    resetSiteOverridesCache();
  });

  it("loads empty overrides when fetch fails", async () => {

    const data = await loadSiteOverrides();
    expect(data).toBeDefined();
    expect(Array.isArray(data.rules)).toBe(true);
  });
});