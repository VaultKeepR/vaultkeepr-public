

















export {};

if (typeof globalThis.TextEncoder === "undefined") {

  globalThis.TextEncoder = (await import("util")).TextEncoder as typeof globalThis.TextEncoder;
}

if (typeof globalThis.TextDecoder === "undefined") {

  globalThis.TextDecoder = (await import("util")).TextDecoder as unknown as typeof globalThis.TextDecoder;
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