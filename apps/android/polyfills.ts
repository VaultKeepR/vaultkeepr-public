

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


if (typeof globalThis.TextDecoder === "undefined") {
  (globalThis as any).TextDecoder = class TextDecoder {
    readonly encoding: string;
    constructor(label = "utf-8") {
      const enc = label.toLowerCase().replace(/[^a-z0-9-]/g, "");
      if (enc !== "utf-8" && enc !== "utf8") {
        throw new RangeError(`TextDecoder polyfill only supports UTF-8, got "${label}"`);
      }
      this.encoding = "utf-8";
    }
    decode(input?: ArrayBuffer | ArrayBufferView): string {
      if (!input) return "";
      const bytes =
      input instanceof Uint8Array ?
      input :
      input instanceof ArrayBuffer ?
      new Uint8Array(input) :
      new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      let str = "";
      for (let i = 0; i < bytes.length;) {
        const b = bytes[i];
        if (b < 0x80) {
          str += String.fromCharCode(b);
          i++;
        } else if (b < 0xe0) {
          str += String.fromCharCode((b & 0x1f) << 6 | bytes[i + 1] & 0x3f);
          i += 2;
        } else if (b < 0xf0) {
          str += String.fromCharCode(
            (b & 0x0f) << 12 | (bytes[i + 1] & 0x3f) << 6 | bytes[i + 2] & 0x3f
          );
          i += 3;
        } else {
          const cp =
          (b & 0x07) << 18 |
          (bytes[i + 1] & 0x3f) << 12 |
          (bytes[i + 2] & 0x3f) << 6 |
          bytes[i + 3] & 0x3f;
          const offset = cp - 0x10000;
          str += String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
          i += 4;
        }
      }
      return str;
    }
  };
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








try {
  const QuickCrypto = require("react-native-quick-crypto");
  if (typeof globalThis.crypto === "undefined") {
    (globalThis as any).crypto = QuickCrypto;
  } else {

    const target = globalThis.crypto as unknown as Record<string, unknown>;
    const source = QuickCrypto as Record<string, unknown>;
    for (const key of Object.keys(source)) {
      if (!target[key]) {
        try {
          target[key] = source[key];
        } catch (_) {

        }
      }
    }
  }
} catch (_) {

}