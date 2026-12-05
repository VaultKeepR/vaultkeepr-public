









































import { ProtonPassElement } from "./ProtonPassElement";











let _cachedHash: string | null = null;

function computeTagHash(): string {



  const id = (() => {
    try {
      if (typeof chrome !== "undefined" && chrome?.runtime?.id) {
        return chrome.runtime.id;
      }
    } catch {


    }
    return "vault-keepr-dev";
  })();

  let h = 5381;
  for (let i = 0; i < id.length; i++) {
    h = (h << 5) + h + id.charCodeAt(i) | 0;
  }
  return (h >>> 0).toString(36).slice(0, 6);
}

export function getRootTagName(): string {
  if (!_cachedHash) _cachedHash = computeTagHash();
  return `vk-root-${_cachedHash}`;
}





export class VaultKeepRRoot extends ProtonPassElement {
  static get observedAttributes(): string[] {
    return ["data-vk-theme"];
  }






  public static __resetHash(): void {
    _cachedHash = null;
  }










  private _reattachHandle: number | ReturnType<typeof setTimeout> | null = null;

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._reattachHandle != null) return;






    if (typeof document !== "undefined" && typeof CustomEvent !== "undefined") {
      try {
        document.dispatchEvent(
          new CustomEvent("vk-root-removed", { bubbles: false, cancelable: false })
        );
      } catch {


      }
    }
    const schedule =
    typeof (globalThis as {requestIdleCallback?: typeof globalThis.requestIdleCallback;}).
    requestIdleCallback === "function" ?
    (cb: () => void) =>
    (globalThis as unknown as {requestIdleCallback: (cb: () => void) => number;}).
    requestIdleCallback(cb) :
    (cb: () => void) => setTimeout(cb, 0);
    this._reattachHandle = schedule(() => {
      this._reattachHandle = null;
      if (this.isConnected) return;



      if (typeof document === "undefined") return;
      if (!document.body) return;
      document.body.appendChild(this);
    });
  }
}