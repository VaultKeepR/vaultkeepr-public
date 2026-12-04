import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { slmEngine, splitClauses } from "../../slm-engine";

// Fake ONNX engine: scores a clause as hard_deletion=0.9 when it mentions "delete".
function installFakeOnnx(opts: { ready?: boolean; fail?: boolean } = {}) {
  const analyzeClauses = vi.fn(async (clauses: string[]) =>
    clauses.map((c) => {
      if (opts.fail) throw new Error("boom");
      return c.toLowerCase().includes("delete") ? { hard_deletion: 0.9 } : { hard_deletion: 0.01 };
    })
  );
  (globalThis as any).__VK_TOS_ONNX__ = {
    isReady: () => opts.ready ?? true,
    ensureDownloaded: async () => true,
    analyzeClauses,
    getThresholds: async () => ({ hard_deletion: 0.3 })
  };
  return analyzeClauses;
}

// Filler that contains no keyword of the prefilter and no keyword flag.
const FILLER = "Ce paragraphe décrit les modalités générales du service sans autre précision utile.";

describe("splitClauses", () => {
  it("cuts sentences longer than 400 chars at word boundaries without losing words", () => {
    const long = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
    const out = splitClauses(long);
    expect(out.length).toBeGreaterThan(1);
    for (const c of out) expect(c.length).toBeLessThanOrEqual(400);
    expect(out.join(" ").split(" ")).toEqual(long.split(" "));
  });

  it("drops fragments of 20 chars or fewer", () => {
    expect(splitClauses("Oui. Non. Ceci est une phrase suffisamment longue pour compter.")).toEqual([
      "Ceci est une phrase suffisamment longue pour compter."
    ]);
  });
});

describe("analyzeTOSPipeline", () => {
  beforeEach(() => {
    delete (globalThis as any).__VK_TOS_ONNX__;
  });
  afterEach(() => {
    delete (globalThis as any).__VK_TOS_ONNX__;
  });

  it("scores a deletion clause located beyond the first 6000 characters", async () => {
    installFakeOnnx();
    const filler = Array.from({ length: 80 }, () => FILLER).join(" ");
    const text = `${filler} We may retain your data after you delete your account.`;
    expect(text.length).toBeGreaterThan(6000);

    const res = await slmEngine.analyzeTOSPipeline(text, "en");

    expect(res.mode).toBe("neural");
    expect(res.flags.hardDeletion).toBe(true);
    expect(res.coverage.complete).toBe(true);
    expect(res.coverage.totalChars).toBe(text.length);
  });

  it("keeps a keyword flag even when the neural pass finds nothing", async () => {
    installFakeOnnx();
    const text = "We will sell your data to third parties for commercial purposes. " + FILLER;

    const res = await slmEngine.analyzeTOSPipeline(text, "en");

    expect(res.mode).toBe("neural");
    expect(res.flags.dataSelling).toBe(true);
    expect(res.riskScore).toBeGreaterThanOrEqual(30);
  });

  it("scores at most MAX_CLAUSES_SCORED clauses in batches of 16 and reports partial coverage", async () => {
    const analyze = installFakeOnnx();
    const text = Array.from({ length: 250 }, (_, i) => `We may delete record number ${i} from the archive.`).join(" ");

    const res = await slmEngine.analyzeTOSPipeline(text, "en");

    expect(res.coverage.candidateClauses).toBe(250);
    expect(res.coverage.scoredClauses).toBe(200);
    expect(res.coverage.complete).toBe(false);
    const total = analyze.mock.calls.reduce((n, call) => n + (call[0] as string[]).length, 0);
    expect(total).toBe(200);
    for (const call of analyze.mock.calls) expect((call[0] as string[]).length).toBeLessThanOrEqual(16);
  });

  it("falls back to keywords and reports incomplete coverage when the model is not ready", async () => {
    const analyze = installFakeOnnx({ ready: false });
    const res = await slmEngine.analyzeTOSPipeline("We may delete your account at any time.", "en");

    expect(analyze).not.toHaveBeenCalled();
    expect(res.mode).toBe("basic");
    expect(res.coverage.complete).toBe(false);
    expect(res.coverage.scoredClauses).toBe(0);
  });

  it("falls back to keywords when inference throws", async () => {
    installFakeOnnx({ fail: true });
    const res = await slmEngine.analyzeTOSPipeline("We will sell your data to third parties.", "en");

    expect(res.mode).toBe("basic");
    expect(res.flags.dataSelling).toBe(true);
    expect(res.coverage.complete).toBe(false);
  });
});
