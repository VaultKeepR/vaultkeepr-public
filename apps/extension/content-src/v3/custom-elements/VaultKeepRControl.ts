
















import { ProtonPassElement } from "./ProtonPassElement";

let _cachedHash: string | null = null;

function computeControlTagHash(): string {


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
  const seed = `control:${id}`;
  for (let i = 0; i < seed.length; i++) {
    h = (h << 5) + h + seed.charCodeAt(i) | 0;
  }
  return (h >>> 0).toString(36).slice(0, 6);
}

export function getControlTagName(): string {
  if (!_cachedHash) _cachedHash = computeControlTagHash();
  return `vk-control-${_cachedHash}`;
}

export class VaultKeepRControl extends ProtonPassElement {
  static __resetHash(): void {
    _cachedHash = null;
  }
}