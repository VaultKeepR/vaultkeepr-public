




































import { logger } from "@vaultkeepr/logger";
import bundledRules from "./website-rules.json";
import { parentElementAcrossShadow } from "./visibility";
import type { FormIntent } from "./fathom";
import { querySelectorAllDeep } from "../../dom-query";

export type FormType =
"LOGIN" |
"REGISTER" |
"PASSWORD_CHANGE" |
"CREDIT_CARD" |
"IDENTITY" |
"RECOVERY" |
"OTP" |
"NOOP";

export type FieldType =
"USERNAME" |
"USERNAME_HIDDEN" |
"EMAIL" |
"PASSWORD_CURRENT" |
"PASSWORD_NEW" |
"PASSWORD_CONFIRM" |
"OTP" |
"CREDIT_CARD_NUMBER" |
"CREDIT_CARD_EXP" |
"CREDIT_CARD_CSC" |
"IDENTITY" |
"UNKNOWN";

export interface FieldRule {
  selector: string;
  fieldType: FieldType;
}

export interface IncludeRule {
  selector: string;
  formType: FormType;
  fields?: FieldRule[];


  matchIframes?: boolean;





  fillStrategy?: {

    prefer?: "setter" | "masked" | "paste" | "execCommand";

    delayMs?: number;


    hiddenFields?: Array<{selector: string;fieldType: FieldType;}>;
  };
}

export interface HostRule {
  include?: IncludeRule[];
  exclude?: string[];
}

export interface WebsiteRules {
  version: number;
  rules: Record<string, HostRule>;
}


export const VK_TYPE_ATTR = "data-vk-type";
export const VK_SKIP_ATTR = "data-vk-skip";

const FIELD_TYPES = new Set<FieldType>([
  "USERNAME", "USERNAME_HIDDEN", "EMAIL", "PASSWORD_CURRENT", "PASSWORD_NEW",
  "PASSWORD_CONFIRM", "OTP", "CREDIT_CARD_NUMBER", "CREDIT_CARD_EXP",
  "CREDIT_CARD_CSC", "IDENTITY", "UNKNOWN",
]);
const FORM_INTENTS: Record<FormType, FormIntent> = {
  LOGIN: "login", REGISTER: "signup", PASSWORD_CHANGE: "changePassword",
  CREDIT_CARD: "checkout", IDENTITY: "identity", RECOVERY: "changePassword",
  OTP: "unknown", NOOP: "unknown",
};

export function getWebsiteFieldType(el: Element): FieldType | null {
  const value = el.getAttribute(VK_TYPE_ATTR) as FieldType | null;
  return value && FIELD_TYPES.has(value) ? value : null;
}

export function getWebsiteFormScope(el: Element): Element | null {
  let current: Element | null = el;
  while (current) {
    const value = current.getAttribute(VK_TYPE_ATTR) as FormType | null;
    // IDENTITY on an input is a generic field rule, not a whole-form intent.
    if (value && Object.prototype.hasOwnProperty.call(FORM_INTENTS, value) && !(value === "IDENTITY" && current.matches("input, select, textarea"))) return current;
    current = parentElementAcrossShadow(current);
  }
  return null;
}

export function getWebsiteFormType(el: Element): FormType | null {
  return (getWebsiteFormScope(el)?.getAttribute(VK_TYPE_ATTR) as FormType | null) ?? null;
}

export function getWebsiteFormIntent(el: Element): FormIntent | null {
  const type = getWebsiteFormType(el);
  return type ? FORM_INTENTS[type] : null;
}





export function getCurrentHostname(): string | null {
  if (typeof location === "undefined") return null;
  try {
    return location.hostname.toLowerCase();
  } catch {
    return null;
  }
}








export function findRuleForHostname(
rules: WebsiteRules,
hostname: string)
: HostRule | null {
  const lc = hostname.toLowerCase();
  if (rules.rules[lc]) return rules.rules[lc];

  const parts = lc.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join(".");
    if (rules.rules[parent]) return rules.rules[parent];
  }
  return null;
}


export function loadBundledRules(): WebsiteRules {
  return bundledRules as WebsiteRules;
}











export async function loadWebsiteRules(): Promise<WebsiteRules> {

  if (typeof chrome !== "undefined" && chrome?.runtime?.id) {
    try {
      const hostname = getCurrentHostname() ?? "";
      const result = await Promise.race([
      new Promise<WebsiteRules>((resolve, reject) => {
        try {
          chrome.runtime.sendMessage(
            { type: "GET_WEBSITE_RULES", hostname },
            (response: unknown) => {
              if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
              }
              if (
              response &&
              typeof response === "object" &&
              "ok" in response &&
              (response as {ok: boolean;}).ok &&
              "rules" in response)
              {
                const rules = (response as {rules: WebsiteRules;}).rules;
                if (rules && typeof rules === "object" && rules.rules) {
                  resolve(rules);
                  return;
                }
              }
              reject(new Error("Invalid response"));
            }
          );
        } catch (e) {
          reject(e);
        }
      }),
      new Promise<WebsiteRules>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), 1500)
      )]
      );
      return result;
    } catch {

    }
  }
  return loadBundledRules();
}







export function applyRules(
rules: HostRule,
root: Document | ShadowRoot | HTMLElement)
: {included: number;excluded: number;} {
  let included = 0;
  let excluded = 0;

  if (rules.exclude) {
    for (const selector of rules.exclude) {
      try {
        const matches = querySelectorAllDeep<HTMLElement>(selector, root);
        matches.forEach((el) => {


          // Respect selector scope: excluding a captcha must not disable the
          // enclosing login form when these annotations become effective.
          el.setAttribute(VK_SKIP_ATTR, "1");
          excluded += 1;
        });
      } catch (e) {

        if (typeof console !== "undefined") {
          logger.warn(
            "[VaultKeepR] website-rules: invalid exclude selector",
            selector,
            e
          );
        }
      }
    }
  }

  if (rules.include) {
    for (const inc of rules.include) {
      try {
        const matches = querySelectorAllDeep<HTMLElement>(inc.selector, root);
        matches.forEach((el) => {
          el.setAttribute(VK_TYPE_ATTR, inc.formType);
          included += 1;
          if (inc.fields) {
            for (const f of inc.fields) {
              try {
                const fields = querySelectorAllDeep<HTMLElement>(f.selector, el);
                fields.forEach((fld) => {
                  fld.setAttribute(VK_TYPE_ATTR, f.fieldType);
                });
              } catch (e) {
                if (typeof console !== "undefined") {
                  logger.warn(
                    "[VaultKeepR] website-rules: invalid field selector",
                    f.selector,
                    e
                  );
                }
              }
            }
          }
        });
      } catch (e) {
        if (typeof console !== "undefined") {
          logger.warn(
            "[VaultKeepR] website-rules: invalid include selector",
            inc.selector,
            e
          );
        }
      }
    }
  }
  return { included, excluded };
}





export async function applyRulesForCurrentHostname(root: Document | ShadowRoot): Promise<{included: number;excluded: number;}> {
  const hostname = getCurrentHostname();
  if (!hostname) return { included: 0, excluded: 0 };
  const rules = await loadWebsiteRules();
  const host = findRuleForHostname(rules, hostname);
  if (!host) return { included: 0, excluded: 0 };
  return applyRules(host, root);
}