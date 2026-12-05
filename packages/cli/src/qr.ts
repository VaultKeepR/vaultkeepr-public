import { createRequire } from "node:module";

interface QrMatrix {
  addData(data: string): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, col: number): boolean;
}

interface QrMatrixConstructor {
  new (typeNumber: number, errorCorrectLevel: number): QrMatrix;
}

const require = createRequire(import.meta.url);
// qrcode-terminal already ships the matrix builder; reuse it instead of adding
// a QR dependency. Only the vendored builder is used: the rendering below is
// ours (large half-block cells, explicit colours).
const QRCode = require("qrcode-terminal/vendor/QRCode") as QrMatrixConstructor;
const QRErrorCorrectLevel = require("qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel") as {
  M: number;
};

export const QR_QUIET_ZONE = 2;

export interface QrRenderOptions {
  /** ANSI colours force the polarity, so the code stays scannable on any theme. */
  color?: boolean;
  quietZone?: number;
}

/** Half-block cell: top module, then bottom module of the same column. */
function cell(topDark: boolean, bottomDark: boolean): string {
  if (topDark && bottomDark) return "\u2588"; // █
  if (topDark) return "\u2580"; // ▀
  if (bottomDark) return "\u2584"; // ▄
  return " ";
}

function plainCell(dark: boolean): string {
  return dark ? "\u2588\u2588" : "  ";
}

/**
 * Renders a QR code for the terminal: one character per module wide, two modules
 * per line via half blocks (roughly square cells), quiet zone included. With
 * `color`, the block is wrapped in black-on-white so an inverted terminal theme
 * cannot flip the code.
 */
export function renderQr(text: string, options: QrRenderOptions = {}): string {
  const qr = new QRCode(-1, QRErrorCorrectLevel.M);
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = options.quietZone ?? QR_QUIET_ZONE;
  const total = count + quiet * 2;
  const dark = (row: number, col: number): boolean => {
    const r = row - quiet;
    const c = col - quiet;
    if (r < 0 || c < 0 || r >= count || c >= count) return false;
    return qr.isDark(r, c);
  };

  const lines: string[] = [];
  for (let row = 0; row < total; row += 2) {
    let line = "";
    for (let col = 0; col < total; col++) {
      line += cell(dark(row, col), dark(row + 1, col));
    }
    lines.push(line);
  }

  const body = options.color
    ? lines.map((line) => `\u001b[30;47m${line}\u001b[0m`).join("\n")
    : (() => {
        // No colour available (pipe, NO_COLOR): two plain rows per module row.
        const plain: string[] = [];
        for (let row = 0; row < total; row++) {
          let line = "";
          for (let col = 0; col < total; col++) {
            line += plainCell(dark(row, col));
          }
          plain.push(line, line);
        }
        return plain.join("\n");
      })();

  return `${body}\n`;
}

/** Command-facing wrapper: pairing code resolves the render through this. */
export async function renderTerminalQr(text: string): Promise<string> {
  return renderQr(text, { color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR });
}