import { describe, expect, it } from "vitest";
import { clipboardCandidates, copyToClipboard, type ClipboardCandidate } from "../clipboard";

describe("clipboard", () => {
  it("prefers wl-copy on Wayland, xclip on X11, pbcopy on macOS, termux on Termux", () => {
    expect(clipboardCandidates({ platform: "linux", waylandDisplay: "wayland-0", display: "" })[0].bin).toBe(
      "wl-copy"
    );
    expect(clipboardCandidates({ platform: "linux", waylandDisplay: "", display: ":0" })[0].bin).toBe("xclip");
    expect(clipboardCandidates({ platform: "darwin", waylandDisplay: "", display: "" })[0].bin).toBe("pbcopy");
    expect(
      clipboardCandidates({ platform: "linux", waylandDisplay: "", display: "", termux: "0.118" })[0].bin
    ).toBe("termux-clipboard-set");
  });

  it("never puts the value in argv", () => {
    const candidates = clipboardCandidates({ platform: "linux", waylandDisplay: "w", display: ":0" });
    for (const candidate of candidates) {
      for (const arg of candidate.args) {
        expect(arg).not.toMatch(/secret|value/i);
      }
    }
  });

  it("falls through writers that fail and reports the one that worked", async () => {
    const attempted: string[] = [];
    const candidates: ClipboardCandidate[] = [
      { bin: "wl-copy", args: [] },
      { bin: "xclip", args: ["-selection", "clipboard"] }
    ];
    const result = await copyToClipboard("s3cret", {
      candidates,
      runner: async (candidate, text) => {
        attempted.push(candidate.bin);
        expect(text).toBe("s3cret");
        return candidate.bin === "xclip";
      }
    });
    expect(attempted).toEqual(["wl-copy", "xclip"]);
    expect(result).toEqual({ ok: true, bin: "xclip" });
  });

  it("reports failure without leaking the value", async () => {
    const result = await copyToClipboard("top-secret", {
      candidates: [{ bin: "xclip", args: [] }],
      runner: async () => false
    });
    expect(result).toEqual({ ok: false });
    expect(JSON.stringify(result)).not.toContain("top-secret");
  });
});