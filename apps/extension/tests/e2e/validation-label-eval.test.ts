import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { compareRuntime } from "./validation-label-eval.mjs";
import { sha256, featureHash, bindLabels } from "./validation-snapshot.mjs";

// Explicit normative data only, never added to a captured/labelled site corpus.
function fixture(types: string[], predictions: string[], optedOut = false) {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-label-oracle-"));
  const forms = types.map((_, i) => ({ formId: `top/form-${i}`, fields: [{ fieldId: `top/form-${i}/field-0`, formId: `top/form-${i}`, index: 0, name: "same-name", id: "" }] }));
  const html = forms.map(form => `<form data-vk-snapshot-form="${form.formId}"><input data-vk-snapshot-field="${form.fields[0].fieldId}" name="same-name"></form>`).join("");
  const site = { url: "https://synthetic.invalid/scoped-oracle", finalUrl: "https://synthetic.invalid/scoped-oracle", scenario: "normative", step: "initial", htmlFile: "snapshot.html", snapshotHash: sha256(html), featuresSha256: "", page: { title: "", headings: [] }, forms, runtime: {} as any };
  site.featuresSha256 = featureHash(site);
  site.runtime = { hasHook: true, snapshotHash: site.snapshotHash, featuresSha256: site.featuresSha256, runtimeIntent: { type: "unknown" }, forms: forms.map(form => ({ formId: form.formId, intent: "unknown" })), runtimeFields: predictions.map((type, i) => ({ fieldId: forms[i].fields[0].fieldId, formId: forms[i].formId, type, optedOut })) };
  writeFileSync(join(dir, site.htmlFile), html);
  const label = { url: site.url, finalUrl: site.finalUrl, scenario: site.scenario, step: site.step, snapshotHash: site.snapshotHash, featuresSha256: site.featuresSha256, labels: bindLabels(site, { forms: types.map(type => ({ intent: "unknown", confidence: 1, fields: [{ index: 0, type }] })) }) };
  return { dir, site, label };
}

describe("comparaison labels/runtime sans accords par absence", () => {
  it("compare les indices locaux de chaque formulaire sans aplatir sur la première vérité", () => {
    const f = fixture(["email", "currentPassword"], ["email", "password-current"]);
    const result = compareRuntime({ results: [f.site] }, { results: [f.label] }, { dir: f.dir });
    expect(result.passed).toBe(true);
    expect(result.summary.runtime).toMatchObject({ fieldMatch: 2, totalFields: 2, totalIntents: 2 });
  });
  it("n'accorde aucun point à un champ unknown sans observation runtime", () => {
    const f = fixture(["unknown"], []);
    const result = compareRuntime({ results: [f.site] }, { results: [f.label] }, { dir: f.dir });
    expect(result.passed).toBe(false);
    expect(result.summary.runtime.fieldMatch).toBe(0);
    expect(result.summary.missing.runtimeFields).toBe(1);
  });
  it("évalue ignore/captcha et sanctionne un vrai faux positif", () => {
    const f = fixture(["ignore", "captcha"], ["email", "password-current"]);
    const result = compareRuntime({ results: [f.site] }, { results: [f.label] }, { dir: f.dir });
    expect(result.passed).toBe(false);
    expect(result.summary.runtime).toMatchObject({ negativeFields: 2, falsePositiveFields: 2, negativeAbstained: 0 });
  });
  it("compte les sites opt-out distincts, pas les champs", () => {
    const f = fixture(["ignore", "ignore"], ["email", "email"], true);
    const result = compareRuntime({ results: [f.site] }, { results: [f.label] }, { dir: f.dir });
    expect(result.passed).toBe(true);
    expect(result.summary.runtime).toMatchObject({ optedOutTotal: 2, sitesWithOptOut: 1, negativeAbstained: 2 });
  });
  it("refuse les prédictions d'un ancien snapshot, même à URL identique", () => {
    const f = fixture(["email"], ["email"]);
    f.site.runtime.snapshotHash = "c".repeat(64);
    const result = compareRuntime({ results: [f.site] }, { results: [f.label] }, { dir: f.dir });
    expect(result.passed).toBe(false);
    expect(result.summary.runtime.fieldMatch).toBe(0);
  });
});
