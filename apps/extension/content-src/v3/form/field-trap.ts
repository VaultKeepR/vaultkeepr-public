































const ACTION_PREVENTED_KEY = "__vkActionPrevented__";






import { logger } from "@vaultkeepr/logger";
export function preventAction(field: HTMLElement, duration = 500): number {
  const now = Date.now();
  const existing = (field as unknown as Record<string, number>)[ACTION_PREVENTED_KEY] ?? 0;
  const desired = now + Math.min(duration, 5000);
  const expiresAt = Math.max(existing, desired);
  (field as unknown as Record<string, number>)[ACTION_PREVENTED_KEY] = expiresAt;





  setTimeout(() => {
    const current = (field as unknown as Record<string, number>)[ACTION_PREVENTED_KEY] ?? 0;
    if (current <= Date.now()) {
      delete (field as unknown as Record<string, unknown>)[ACTION_PREVENTED_KEY];
    }
  }, Math.max(0, expiresAt - now));
  return expiresAt;
}


export function isActionPrevented(field: HTMLElement | null | undefined): boolean {
  if (!field) return false;
  const expiresAt = (field as unknown as Record<string, number>)[ACTION_PREVENTED_KEY] ?? 0;
  return expiresAt > Date.now();
}










export function runIfNotPrevented(
field: HTMLElement | null | undefined,
callback: () => void)
: boolean {
  if (isActionPrevented(field)) {
    if (typeof console !== "undefined") {
      logger.debug(
        "[VaultKeepR] runIfNotPrevented: action prevented, dropping",
        field?.tagName
      );
    }
    return false;
  }
  try {
    callback();
  } catch (err) {
    if (typeof console !== "undefined") {
      logger.error("[VaultKeepR] runIfNotPrevented callback threw:", err);
    }
  }
  return true;
}






export function preventActionOnForm(form: HTMLFormElement, duration = 500): void {
  if (!form) return;
  const fields = form.querySelectorAll<HTMLElement>("input, select, textarea, button");
  fields.forEach((f) => preventAction(f, duration));
}