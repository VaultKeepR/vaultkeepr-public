

















import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";

export {};

// Tests call the hidden-wallet API directly, so the Node suite opts into the
// pure-JS Argon2id the same way the CLI and the web tab do.
if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}

if (typeof globalThis.TextEncoder === "undefined") {

  globalThis.TextEncoder = (await import("util")).TextEncoder as typeof globalThis.TextEncoder;
}

if (typeof globalThis.TextDecoder === "undefined") {

  globalThis.TextDecoder = (await import("util")).TextDecoder as unknown as typeof globalThis.TextDecoder;
}



// Node 26 exposes `localStorage` as a global that throws unless the process
// was started with --localstorage-file, and it shadows the one jsdom creates.
// Tests that only need a key/value store get an in-memory one.
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  const storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, String(value))
  };
  try {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  } catch {
    (globalThis as any).localStorage = storage;
  }
}

const OriginalTextEncoder = globalThis.TextEncoder;
class PatchedTextEncoder {
  readonly encoding: string;
  constructor() {
    this.encoding = "utf-8";
  }
  encode(input?: string): Uint8Array {
    const enc = new OriginalTextEncoder();
    const view = enc.encode(input);

    const out = new Uint8Array(view.byteLength);
    out.set(view);
    return out;
  }
  encodeInto(
  source: string,
  destination: Uint8Array)
  : {read: number;written: number;} {
    return new OriginalTextEncoder().encodeInto(source, destination);
  }
}

globalThis.TextEncoder = PatchedTextEncoder as unknown as typeof globalThis.TextEncoder;




if (typeof globalThis.Buffer === "undefined") {

  globalThis.Buffer = (await import("buffer")).Buffer;
}