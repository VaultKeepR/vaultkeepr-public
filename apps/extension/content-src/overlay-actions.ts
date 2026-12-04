









import { sanitizeForChromeMessage, getActiveLoginAnchor } from "./utils";
import {
  isTrulyVisible,
  findLoginForm,
  findLoginPairForAnchor } from
"./login-detect";
import { simulateUserFill } from "./fill-handler";
import { generatePassword, addToGeneratedHistory } from "./password-gen";

const _isFr =
typeof navigator !== "undefined" &&
(navigator.language || "en").slice(0, 2) === "fr";

export interface AliasAndFillResult {
  ok: boolean;
  alias?: string;
  password?: string;

  error?: string;

  isPremiumError?: boolean;









  needsLicenseKey?: boolean;
}





function fillAllVisiblePasswordFields(value: string): void {
  const pwFields = document.querySelectorAll<HTMLInputElement>(
    'input[type="password"]'
  );
  for (const f of pwFields) {
    if (isTrulyVisible(f)) simulateUserFill(f, value);
  }
}













function fillAllVisibleEmailFields(value: string): void {
  const filled = new WeakSet<HTMLInputElement>();


  const anchor = getActiveLoginAnchor() as HTMLInputElement | null;
  let found =
  anchor && findLoginPairForAnchor(anchor) || findLoginForm();
  if (found && !found.usernameInput) {
    const fallback = findLoginForm();
    if (fallback?.usernameInput) found = fallback;
  }
  if (found?.usernameInput && isTrulyVisible(found.usernameInput)) {
    simulateUserFill(found.usernameInput, value);
    filled.add(found.usernameInput);
  }



  const emailFields = document.querySelectorAll<HTMLInputElement>(
    'input[type="email"], input[autocomplete="email"], input[name="email"]'
  );
  for (const f of emailFields) {
    if (isTrulyVisible(f) && !filled.has(f)) simulateUserFill(f, value);
  }
}







export function generateAndFillPassword(length = 20): string {
  const pwd = generatePassword({ length });
  addToGeneratedHistory(pwd, length);
  fillAllVisiblePasswordFields(pwd);
  return pwd;
}








export function createAliasAndFill(
pageUrl: string,
siteName: string | null,
timeoutMs = 10000)
: Promise<AliasAndFillResult> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        error: _isFr ? "Delai depasse. Reessayez." : "Timed out. Try again."
      });
    }, timeoutMs);

    try {
      chrome.runtime.sendMessage(
        sanitizeForChromeMessage({
          type: "CREATE_ALIAS_AND_ENTRY",
          data: { pageUrl, siteName }
        }),
        (res: {ok?: boolean;alias?: string;password?: string;error?: string;needsLicenseKey?: boolean;} | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);

          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              error: chrome.runtime.lastError.message || "Extension error"
            });
            return;
          }

          if (res?.ok && res.alias) {
            const finalPwd = res.password || generatePassword({ length: 20 });
            if (res.password) addToGeneratedHistory(res.password, 20);
            fillAllVisibleEmailFields(res.alias);
            fillAllVisiblePasswordFields(finalPwd);
            resolve({ ok: true, alias: res.alias, password: finalPwd });
            return;
          }

          const errMsg = (res?.error || "").trim();
          resolve({
            ok: false,
            error: errMsg || undefined,
            isPremiumError: /premium/i.test(errMsg),
            needsLicenseKey: !!res?.needsLicenseKey
          });
        }
      );
    } catch (e) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, error: (e as Error)?.message || "Network error" });
    }
  });
}