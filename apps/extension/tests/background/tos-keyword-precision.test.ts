import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { slmEngine } from "../../slm-engine";

// Keyword-only mode (no ONNX engine): these tests pin the keyword detector's precision.
describe("TOS keyword detector: precision", () => {
  beforeEach(() => {
    delete (globalThis as any).__VK_TOS_ONNX__;
  });
  afterEach(() => {
    delete (globalThis as any).__VK_TOS_ONNX__;
  });

  const analyze = async (text: string, lang = "en") => (await slmEngine.analyzeTOSPipeline(text, lang)).flags;

  // False positives reported on our own terms and privacy pages.
  it("does not flag 'third parties' used as a dependency, not as data sharing", async () => {
    const f = await analyze("Third-party services The Service relies on third parties (blockchain networks, IPFS nodes).");
    expect(f.dataSelling).toBe(false);
  });

  it("does not flag 'third-party wallet apps' in a smart wallet definition", async () => {
    const f = await analyze("Smart Wallet: an embedded smart contract wallet, used without requiring third-party wallet apps.");
    expect(f.dataSelling).toBe(false);
  });

  it("does not flag 'cannot be waived' as binding arbitration", async () => {
    const f = await analyze("You keep your consumer rights that cannot be waived.");
    expect(f.bindingArbitration).toBe(false);
  });

  it("does not flag a negated sentence about third-party trackers", async () => {
    const f = await analyze("We do not use advertising cookies or third-party trackers.");
    expect(f.dataSelling).toBe(false);
    expect(f.tracking).toBe(false);
  });

  it("does not flag 'DApp tracking' as tracking", async () => {
    const f = await analyze("Scan tools: integrated local tools such as DApp tracking, breach scanner, and security badge.");
    expect(f.tracking).toBe(false);
  });

  it("does not flag a French elided negation about tracers and profiling", async () => {
    const f = await analyze("Nous n'utilisons ni cookie publicitaire ni traceur tiers.", "fr");
    expect(f.tracking).toBe(false);
    const g = await analyze("Aucun profilage inter-sites n'est réalisé.", "fr");
    expect(g.tracking).toBe(false);
  });

  it("does not flag 'this is' as an 'as is' warranty disclaimer", async () => {
    const f = await analyze("This is a summary of the service.");
    expect(f.liabilityLimitation).toBe(false);
  });

  // True positives must still be detected.
  it("flags an explicit sale of personal data", async () => {
    const f = await analyze("We sell your personal data to advertisers.");
    expect(f.dataSelling).toBe(true);
  });

  it("flags data shared with third parties for targeted advertising", async () => {
    const f = await analyze("We share your data with third parties for targeted advertising.");
    expect(f.dataSelling).toBe(true);
  });

  it("flags binding arbitration", async () => {
    const f = await analyze("Disputes are resolved by binding arbitration.");
    expect(f.bindingArbitration).toBe(true);
  });

  it("flags a class action waiver", async () => {
    const f = await analyze("You agree to a class action waiver.");
    expect(f.bindingArbitration).toBe(true);
  });

  it("flags unilateral changes to the terms", async () => {
    const f = await analyze("We may modify, suspend, or discontinue parts of the Service.");
    expect(f.unilateralChanges).toBe(true);
  });

  it("flags an 'as is' warranty disclaimer", async () => {
    const f = await analyze("The Service is provided \"as is\" and \"as available\".");
    expect(f.liabilityLimitation).toBe(true);
  });
});

// Neural pass gating: the model is simulated with a fixed score per clause text.
describe("neural flags need a lexical cue in the same clause", () => {
  const thresholds = { data_selling: 0.35, hard_deletion: 0.3, tracking: 0.65 };
  const installModel = (scoreFor: (clause: string) => Record<string, number>) => {
    (globalThis as any).__VK_TOS_ONNX__ = {
      isReady: () => true,
      ensureDownloaded: async () => true,
      analyzeClauses: async (clauses: string[]) => clauses.map(scoreFor),
      getThresholds: async () => thresholds,
    };
  };
  const run = async (clause: string, scores: Record<string, number>, lang = "en") => {
    installModel((c) => (c === clause ? scores : {}));
    return (await slmEngine.analyzeTOSPipeline(clause, lang)).flags;
  };
  beforeEach(() => {
    delete (globalThis as any).__VK_TOS_ONNX__;
  });
  afterEach(() => {
    delete (globalThis as any).__VK_TOS_ONNX__;
  });

  it("drops a neural data_selling flag on a dependency clause with no sale cue", async () => {
    const f = await run("The Service relies on third parties (blockchain networks, payment processors).", { data_selling: 0.9 });
    expect(f.dataSelling).toBe(false);
  });

  it("keeps a neural data_selling flag when the clause describes a sale", async () => {
    const f = await run("We sell your personal data to advertisers.", { data_selling: 0.9 });
    expect(f.dataSelling).toBe(true);
  });

  it("drops a neural data_selling flag on a negated sale", async () => {
    const f = await run("We do not sell your personal data.", { data_selling: 0.9 });
    expect(f.dataSelling).toBe(false);
  });

  it("drops a neural hard_deletion flag on a positive deletion statement", async () => {
    const f = await run("Account deletion appears to be available in your settings.", { hard_deletion: 0.9 });
    expect(f.hardDeletion).toBe(false);
  });

  it("keeps a neural hard_deletion flag when deletion is obstructed", async () => {
    const f = await run("We may retain your data for 30 days after you delete your account.", { hard_deletion: 0.9 });
    expect(f.hardDeletion).toBe(true);
  });

  it("keeps a neural tracking flag when the clause names tracking", async () => {
    const f = await run("Our analytics service uses tracking cookies to measure usage.", { tracking: 0.9 });
    expect(f.tracking).toBe(true);
  });

  it("drops a neural tracking flag on the extension running on visited sites", async () => {
    const f = await run("The browser extension may run on the sites you visit to offer autofill.", { tracking: 0.9 });
    expect(f.tracking).toBe(false);
  });

  it("applies the French cues", async () => {
    const f = await run("Nous ne vendons pas vos données à des tiers.", { data_selling: 0.9 }, "fr");
    expect(f.dataSelling).toBe(false);
    const g = await run("Nous vendons vos données à des annonceurs.", { data_selling: 0.9 }, "fr");
    expect(g.dataSelling).toBe(true);
  });
});
