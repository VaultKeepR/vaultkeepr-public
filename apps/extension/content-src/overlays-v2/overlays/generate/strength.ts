


















import { calculatePasswordStrength } from "../../../../../../packages/core/src/passwordStrength";
import type {
  PasswordStrengthLevel,
  PasswordStrengthResult } from
"../../../../../../packages/core/src/passwordStrength";

export type { PasswordStrengthLevel };

export interface StrengthSummary {
  level: PasswordStrengthLevel;

  score: number;
}








export function getPasswordStrength(password: string): StrengthSummary {
  if (!password) return { level: "weak", score: 0 };
  let result: PasswordStrengthResult;
  try {
    result = calculatePasswordStrength(password);
  } catch (_err) {
    return fallbackHeuristic(password);
  }
  return { level: result.strength, score: result.score };
}






function fallbackHeuristic(password: string): StrengthSummary {
  if (password.length < 8) return { level: "weak", score: 10 };
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const charsetCount = [hasUpper, hasLower, hasNumber, hasSymbol].filter(
    Boolean
  ).length;
  if (password.length >= 16 && charsetCount >= 3) {
    return { level: "strong", score: 90 };
  }
  if (password.length >= 12 && charsetCount >= 2) {
    return { level: "medium", score: 60 };
  }
  return { level: "weak", score: 30 };
}