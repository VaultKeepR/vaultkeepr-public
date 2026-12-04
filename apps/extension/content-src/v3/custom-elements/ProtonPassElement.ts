





































import { logger } from "@vaultkeepr/logger";
import { SafeHTMLElement } from "./SafeHTMLElement";


const INITIAL_ALLOWED_ATTRS: readonly string[] = [
"data-vk-role",
"data-vk-theme",
"aria-hidden",
"aria-label",
"aria-describedby",
"popover",


"style"];



const MAX_REMOVAL_ATTEMPTS = 25;

export class ProtonPassElement extends SafeHTMLElement {
  private _observer: MutationObserver | null = null;
  private _removalCounts = new Map<string, number>();






  private static _allowedAttrs: Set<string> = new Set(INITIAL_ALLOWED_ATTRS);


  public static __resetAllowedAttrs(): void {
    ProtonPassElement._allowedAttrs = new Set(INITIAL_ALLOWED_ATTRS);
  }

  connectedCallback(): void {
    if (this._observer) return;
    this._observer = new MutationObserver(this._onMutate);
    this._observer.observe(this, {
      attributes: true,
      attributeOldValue: false
    });
  }

  disconnectedCallback(): void {
    if (!this._observer) return;
    this._observer.disconnect();
    this._observer = null;
  }







  public static __getAllowedAttrs(): readonly string[] {
    return Array.from(ProtonPassElement._allowedAttrs);
  }

  private _onMutate = (mutations: MutationRecord[]): void => {
    for (const m of mutations) {
      const attr = m.attributeName;
      if (!attr) continue;
      if (ProtonPassElement._allowedAttrs.has(attr)) continue;

      const count = this._removalCounts.get(attr) ?? 0;
      if (count >= MAX_REMOVAL_ATTEMPTS) {



        ProtonPassElement._allowedAttrs.add(attr);
        if (typeof console !== "undefined") {
          logger.error(
            `[VaultKeepR] Custom-element attribute "${attr}" permanently whitelisted after ${MAX_REMOVAL_ATTEMPTS} revert attempts — page is tampering with our UI.`
          );
        }
        continue;
      }

      this._removalCounts.set(attr, count + 1);
      this.removeAttribute(attr);
    }
  };
}