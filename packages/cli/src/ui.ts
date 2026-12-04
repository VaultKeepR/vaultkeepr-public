import { createInterface } from "node:readline/promises";

export interface CliIO {
  out(text: string): void;
  err(text: string): void;
}

export const defaultIO: CliIO = {
  out: (text) => {
    process.stdout.write(text);
  },
  err: (text) => {
    process.stderr.write(text);
  }
};

const RESET = "\u001b[0m";

export interface Palette {
  bold(text: string): string;
  dim(text: string): string;
  red(text: string): string;
  green(text: string): string;
  yellow(text: string): string;
  cyan(text: string): string;
  magenta(text: string): string;
}

function wrap(enabled: boolean) {
  return (code: number) => (text: string) =>
    enabled ? `\u001b[${code}m${text}${RESET}` : text;
}

export function palette(enabled: boolean): Palette {
  return {
    bold: wrap(enabled)(1),
    dim: wrap(enabled)(2),
    red: wrap(enabled)(31),
    green: wrap(enabled)(32),
    yellow: wrap(enabled)(33),
    cyan: wrap(enabled)(36),
    magenta: wrap(enabled)(35)
  };
}

/** Colour is for humans: off when piped, off with NO_COLOR, off with TERM=dumb. */
export function colorEnabled(): boolean {
  return Boolean(process.stdout.isTTY) && process.env.NO_COLOR === undefined && process.env.TERM !== "dumb";
}

function visibleLength(text: string): number {
  // Cells built here never carry ANSI codes; the guard keeps column maths honest
  // if a caller ever passes coloured text.
  return text.replace(/\u001b\[[0-9;]*m/g, "").length;
}

function pad(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - visibleLength(text)));
}

export interface TableStyle {
  colors?: boolean;
  /** Column index whose cell is coloured by `cellColor`. */
  cellColor?: Record<number, (value: string) => string>;
}

/** Column-aligned table with a header rule. Widths are computed on plain text. */
export function formatTable(
  headers: string[],
  rows: string[][],
  style: TableStyle = {}
): string {
  const paletteValue = palette(Boolean(style.colors));
  const widths = headers.map((header, index) =>
    Math.max(visibleLength(header), ...rows.map((row) => visibleLength(row[index] ?? "")))
  );
  const line = (cells: string[], colorize: boolean) =>
    cells
      .map((value, index) => {
        const padded = pad(value, widths[index]);
        const color = colorize ? style.cellColor?.[index] : undefined;
        return color ? color(padded) : padded;
      })
      .join("  ")
      .replace(/\s+$/, "");

  const header = line(headers.map((h) => h.toUpperCase()), false);
  const rule = widths.map((width) => "─".repeat(width)).join("  ");
  const body = rows.map((row) => line(row, true));
  return `${paletteValue.dim(rule)}
${paletteValue.bold(header)}
${paletteValue.dim(rule)}
${body.join("\n")}`;
}

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/** One-line spinner on stderr. No-op (and silent) when stderr is not a TTY. */
export class Spinner {
  private timer: NodeJS.Timeout | null = null;
  private frame = 0;
  private label: string;
  private readonly interactive: boolean;

  constructor(private readonly io: CliIO, label: string) {
    this.label = label;
    this.interactive = Boolean(process.stderr.isTTY);
  }

  start(): this {
    if (!this.interactive) return this;
    this.timer = setInterval(() => {
      this.frame = (this.frame + 1) % SPINNER_FRAMES.length;
      this.io.err(`\r\u001b[2K${SPINNER_FRAMES[this.frame]} ${this.label}`);
    }, 90);
    return this;
  }

  update(label: string): void {
    this.label = label;
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.interactive) this.io.err("\r\u001b[2K");
  }
}

export interface AskOptions {
  /** Secret answers are never echoed, never printed back. */
  secret?: boolean;
  input?: NodeJS.ReadStream;
  output?: NodeJS.WritableStream;
}

function askPiped(question: string, input: NodeJS.ReadStream, output: NodeJS.WritableStream) {
  const rl = createInterface({ input, output, terminal: false });
  return rl
    .question(question)
    .then((answer) => {
      rl.close();
      return answer;
    })
    .catch((error: unknown) => {
      rl.close();
      throw error;
    });
}

/** Prompts for a line. `secret` masks the echo when a TTY is available. */
export async function ask(question: string, options: AskOptions = {}): Promise<string> {
  const input = options.input ?? (process.stdin as NodeJS.ReadStream);
  const output = options.output ?? process.stdout;
  if (!options.secret || !input.isTTY || typeof input.setRawMode !== "function") {
    // Piped stdin is never echoed by the terminal anyway.
    return (await askPiped(question, input, output)).trim();
  }

  output.write(question);
  input.setRawMode(true);
  input.resume();
  input.setEncoding("utf8");
  return await new Promise<string>((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      input.removeListener("data", onData);
      input.setRawMode(false);
      input.pause();
      output.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          finish();
          return;
        }
        if (char === "\u0003") {
          finish(new Error("interrupted"));
          return;
        }
        if (char === "\u007f") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            output.write("\b \b");
          }
          continue;
        }
        value += char;
        output.write("•");
      }
    };
    input.on("data", onData);
  });
}