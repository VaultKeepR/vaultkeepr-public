




function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}




async function sha256(data: ArrayBuffer): Promise<ArrayBuffer> {

  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    return globalThis.crypto.subtle.digest("SHA-256", data);
  }
  throw new Error("SHA-256 not available in this environment");
}





export function installCryptoMock() {
  if (!globalThis.crypto) {
    (globalThis as any).crypto = {};
  }


  if (!globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues = ((arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) {
        arr[i] = Math.floor(Math.random() * 256);
      }
      return arr;
    }) as Crypto["getRandomValues"];
  }


  if (!globalThis.crypto.subtle) {
    (globalThis.crypto as any).subtle = {
      digest: sha256,
      importKey: vi.fn(async () => ({})),
      deriveKey: vi.fn(async () => ({})),
      deriveBits: vi.fn(async (_algo: any, _key: any, bits: number) => {
        return crypto.getRandomValues(new Uint8Array(bits / 8)).buffer;
      }),
      encrypt: vi.fn(async () => {
        return crypto.getRandomValues(new Uint8Array(64)).buffer;
      }),
      decrypt: vi.fn(async (_algo: any, _key: any, data: ArrayBuffer) => {

        return data;
      }),
      sign: vi.fn(async () => crypto.getRandomValues(new Uint8Array(64)).buffer),
      verify: vi.fn(async () => true),
      generateKey: vi.fn(async () => ({})),
      wrapKey: vi.fn(async () => ({})),
      unwrapKey: vi.fn(async () => ({}))
    };
  }
}

export { hexToBytes, bytesToHex };