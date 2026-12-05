import { spawn } from "node:child_process";

export interface ClipboardCandidate {
  bin: string;
  args: string[];
}

export interface ClipboardEnv {
  platform?: NodeJS.Platform;
  waylandDisplay?: string;
  display?: string;
  termux?: string;
}

/**
 * Clipboard writers, most specific first: Wayland, X11, macOS, Termux. The
 * value travels on stdin, never in argv (ps and shell history would see it).
 */
export function clipboardCandidates(env: ClipboardEnv = {}): ClipboardCandidate[] {
  const platform = env.platform ?? process.platform;
  const wayland = env.waylandDisplay ?? process.env.WAYLAND_DISPLAY;
  const display = env.display ?? process.env.DISPLAY;
  const termux = env.termux ?? process.env.TERMUX_VERSION;

  const candidates: ClipboardCandidate[] = [];
  if (wayland) candidates.push({ bin: "wl-copy", args: [] });
  if (display) candidates.push({ bin: "xclip", args: ["-selection", "clipboard"] });
  if (platform === "darwin") candidates.push({ bin: "pbcopy", args: [] });
  if (termux) candidates.push({ bin: "termux-clipboard-set", args: [] });
  // Generic tail: the tools a box may have even without the matching variable.
  candidates.push(
    { bin: "wl-copy", args: [] },
    { bin: "xclip", args: ["-selection", "clipboard"] },
    { bin: "xsel", args: ["--clipboard", "--input"] },
    { bin: "pbcopy", args: [] },
    { bin: "termux-clipboard-set", args: [] }
  );

  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = `${candidate.bin} ${candidate.args.join(" ")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type ClipboardRunner = (
  candidate: ClipboardCandidate,
  text: string
) => Promise<boolean>;

/** Writes `text` on the candidate's stdin; false when the binary is absent or fails. */
export const defaultClipboardRunner: ClipboardRunner = (candidate, text) =>
  new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    try {
      const child = spawn(candidate.bin, candidate.args, {
        stdio: ["pipe", "ignore", "ignore"]
      });
      child.on("error", () => done(false));
      child.on("close", (code) => done(code === 0));
      child.stdin.on("error", () => done(false));
      child.stdin.end(text);
    } catch {
      done(false);
    }
  });

export interface CopyResult {
  ok: boolean;
  bin?: string;
}

/** Tries each writer in order; reports which one worked, never the value. */
export async function copyToClipboard(
  text: string,
  options: { candidates?: ClipboardCandidate[]; runner?: ClipboardRunner } = {}
): Promise<CopyResult> {
  const runner = options.runner ?? defaultClipboardRunner;
  const candidates = options.candidates ?? clipboardCandidates();
  for (const candidate of candidates) {
    if (await runner(candidate, text)) return { ok: true, bin: candidate.bin };
  }
  return { ok: false };
}