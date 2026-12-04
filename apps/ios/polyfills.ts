




if (typeof globalThis === "undefined") {
  (function () {
    const g =
    (typeof global !== "undefined" ? global : undefined) ?? (
    typeof self !== "undefined" ? self : undefined) ??
    function (): object {
      return (typeof global !== "undefined" ? global : self) as object;
    }();
    (g as Record<string, unknown>).globalThis = g;
  })();
}

if (typeof Object.fromEntries === "undefined") {
  Object.fromEntries = function <K extends string, V>(entries: Iterable<[K, V]>): Record<K, V> {
    const obj: Record<string, V> = {};
    for (const [k, v] of entries) {
      obj[String(k)] = v;
    }
    return obj as Record<K, V>;
  };
}



if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
  try {
    const QuickCrypto = require("react-native-quick-crypto");
    console.log("[polyfills] QuickCrypto type:", typeof QuickCrypto);
    if (typeof globalThis.crypto === "undefined") {
      (globalThis as any).crypto = QuickCrypto;
    } else {
      Object.assign(globalThis.crypto, QuickCrypto);
    }
    if (!(globalThis.crypto as any).subtle) {
      (globalThis.crypto as any).subtle = new Proxy({}, {
        get(target, prop) {
          console.log("[polyfills] Accessing crypto.subtle." + String(prop));
          return undefined;
        }
      });
    }
    console.log("[polyfills] globalThis.crypto type:", typeof globalThis.crypto, "subtle type:", typeof globalThis.crypto.subtle);
  } catch (e) {console.error("[polyfills] QuickCrypto failed:", e);}
}




if (typeof globalThis.WebAssembly === "undefined") {
  console.log("[polyfills] WebAssembly not available (Hermes). CRDT sync will use JSON fallback.");
}