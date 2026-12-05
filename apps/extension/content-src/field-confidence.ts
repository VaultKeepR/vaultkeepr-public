import { closestDeep } from "./dom-query";
import { enumerateLoginPairs, isLoginField, isTrulyVisible, type LoginPair } from "./login-detect";
import { getAutocompleteTokens } from "./autofill/field-qualifiers";
import { isFieldOptedOut } from "./autofill/field-model";
import { analyzeFormContext } from "./form-context";
import { computeConfidence, getCachedPageContext } from "./scoring-engine";

export function computeOverlayConfidence(field: HTMLInputElement | null | undefined): number {
  if (!field || !field.isConnected || !isTrulyVisible(field) || isFieldOptedOut(field) || !isLoginField(field)) return 0;
  const pairs = enumerateLoginPairs();
  const password = field.type === "password";
  const pair: LoginPair = pairs.find(p => p.usernameInput === field || p.passwordInput === field) ?? {
    usernameInput: password ? null : field,
    passwordInput: password ? field : null,
    form: closestDeep(field, "form") as HTMLFormElement | null,
    score: 50
  };
  const tokens = pair.usernameInput ? getAutocompleteTokens(pair.usernameInput) : [];
  // When the field itself is the anchored password of a form-less flow, the
  // anchor sits on the credential that matters: proximity is not degraded.
  const proximityPass = pair.usernameInput && pair.passwordInput ? 1 : pair.passwordInput === field ? 1 : 3;
  return computeConfidence(pair, proximityPass, {
    pageContext: getCachedPageContext(),
    formContext: analyzeFormContext(pair.form),
    totalPairs: pairs.filter(p => pair.form ? p.form === pair.form : p === pair).length,
    hasPassword: pair.passwordInput != null,
    usernameByAutocomplete: tokens.includes("username") || tokens.includes("email"),
    proximityScore: 0
  }).score + (() => {
    // A focused, visible, qualified password on a page whose context says
    // "login" is deliberate user intent even without a form or an autocomplete
    // hint (banking step-2 pages). That anchor is worth the open threshold.
    const page = getCachedPageContext();
    return pair.passwordInput === field && page.intent === "login" && page.confidence >= 50 ? 5 : 0;
  })();
}
