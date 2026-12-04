



import { describe, it, expect, beforeEach } from "vitest";
import {
  loadBundledRules,
  findRuleForHostname,
  applyRules,
  applyRulesForCurrentHostname,
  VK_TYPE_ATTR,
  VK_SKIP_ATTR,
  type WebsiteRules } from
"./website-rules";

describe("website-rules", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("loads the bundled rules", () => {
    const rules = loadBundledRules();
    expect(rules.version).toBe(1);
    expect(rules.rules["github.com"]).toBeDefined();
    expect(rules.rules["accounts.google.com"]).toBeDefined();
  });

  it("findRuleForHostname: exact match", () => {
    const rules = loadBundledRules();
    const r = findRuleForHostname(rules, "github.com");
    expect(r).not.toBeNull();
    expect(r?.include?.[0].selector).toBe("form.js-login-form");
  });

  it("findRuleForHostname: subdomain fallback", () => {
    const rules = loadBundledRules();

    const r = findRuleForHostname(rules, "accounts.google.com");
    expect(r).not.toBeNull();
  });

  it("findRuleForHostname: returns null for unknown hostnames", () => {
    const rules = loadBundledRules();
    const r = findRuleForHostname(rules, "example.com");
    expect(r).toBeNull();
  });

  it("findRuleForHostname: case-insensitive", () => {
    const rules = loadBundledRules();
    const r = findRuleForHostname(rules, "GITHUB.COM");
    expect(r).not.toBeNull();
  });

  describe("applyRules", () => {
    it("flags included forms with data-vk-type", () => {
      document.body.innerHTML = `
        <form class="js-login-form" id="f1">
          <input id="login_field" name="login">
          <input id="password" name="password" type="password">
          <button type="submit">Sign in</button>
        </form>
      `;
      const rules: WebsiteRules = {
        version: 1,
        rules: {
          "github.com": {
            include: [
            {
              selector: "form.js-login-form",
              formType: "LOGIN",
              fields: [
              { selector: "#login_field", fieldType: "USERNAME" },
              { selector: "#password", fieldType: "PASSWORD_CURRENT" }]

            }]

          }
        }
      };
      const host = findRuleForHostname(rules, "github.com");
      const result = applyRules(host!, document);
      expect(result.included).toBe(1);
      const form = document.getElementById("f1") as HTMLElement;
      expect(form.getAttribute(VK_TYPE_ATTR)).toBe("LOGIN");
      const loginField = document.getElementById("login_field") as HTMLElement;
      expect(loginField.getAttribute(VK_TYPE_ATTR)).toBe("USERNAME");
      const pwField = document.getElementById("password") as HTMLElement;
      expect(pwField.getAttribute(VK_TYPE_ATTR)).toBe("PASSWORD_CURRENT");
    });

    it("flags excluded forms with data-vk-skip", () => {
      document.body.innerHTML = `
        <form id="logout" action="/logout">
          <button>Logout</button>
        </form>
      `;
      const host = {
        exclude: ["form[action='/logout']"]
      };
      const result = applyRules(host, document);
      expect(result.excluded).toBe(1);
      const form = document.getElementById("logout") as HTMLElement;
      expect(form.getAttribute(VK_SKIP_ATTR)).toBe("1");
    });

    it("handles invalid selectors gracefully", () => {
      const host = { include: [{ selector: "[[[invalid", formType: "LOGIN" as const }] };

      expect(() => applyRules(host, document)).not.toThrow();
    });

    it("returns 0/0 when no rules match the current hostname", async () => {

      const result = await applyRulesForCurrentHostname(document);
      expect(result).toEqual({ included: 0, excluded: 0 });
    });
  });
});