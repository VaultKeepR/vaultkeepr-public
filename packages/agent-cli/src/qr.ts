import qrcode from "qrcode-terminal";

/** Renders the pair URI as a compact QR code for the terminal. */
export function renderTerminalQr(text: string): Promise<string> {
  return new Promise((resolve) => {
    qrcode.generate(text, { small: true }, (rendered: string) => {
      resolve(rendered);
    });
  });
}
