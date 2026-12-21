import type { CustomField, VaultEntry } from "@vaultkeepr/core";
import type { VaultMessageKey } from "../i18n";

export type PasswordSegmentKind = "lower" | "upper" | "digit" | "symbol";

export interface PasswordSegment {
  chunk: string;
  kind: PasswordSegmentKind;
}

export type Translator = (key: VaultMessageKey) => string;

export function passwordSegments(password: string): PasswordSegment[] {
  const segments: PasswordSegment[] = [];
  for (const char of password) {
    const kind: PasswordSegmentKind = /[a-z]/.test(char)
      ? "lower"
      : /[A-Z]/.test(char)
        ? "upper"
        : /[0-9]/.test(char)
          ? "digit"
          : "symbol";
    const last = segments[segments.length - 1];
    if (last && last.kind === kind) {
      last.chunk += char;
    } else {
      segments.push({ chunk: char, kind });
    }
  }
  return segments;
}

export function customFieldValueLabel(field: CustomField, t: Translator): string {
  if (field.type === "boolean") {
    return field.value === "true" ? t("fieldValueYes") : t("fieldValueNo");
  }
  if (field.type === "hidden") {
    return t("fieldHiddenValue");
  }
  return field.value;
}

export function historyRows(entry: VaultEntry): Array<{ password: string; changedAt: number }> {
  return [...(entry.passwordHistory ?? [])].reverse();
}
