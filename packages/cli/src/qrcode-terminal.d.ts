declare module "qrcode-terminal" {
  interface GenerateOptions {
    small?: boolean;
  }
  function generate(
    input: string,
    options: GenerateOptions,
    callback: (rendered: string) => void
  ): void;
  const qrcodeTerminal: { generate: typeof generate };
  export default qrcodeTerminal;
}

declare module "qrcode-terminal/vendor/QRCode" {
  /** Minimal surface of the vendored QR matrix builder used by qrcode-terminal. */
  class QRCode {
    constructor(typeNumber: number, errorCorrectLevel: number);
    addData(data: string): void;
    make(): void;
    getModuleCount(): number;
    isDark(row: number, col: number): boolean;
  }
  export default QRCode;
}

declare module "qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel" {
  const levels: { L: number; M: number; Q: number; H: number };
  export default levels;
}