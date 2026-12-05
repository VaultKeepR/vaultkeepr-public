import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { sha256, featureHash, siteKey, validateSnapshot, bindLabels, validateLabelBinding, labelsAreCurrent, scopedRuntime, installReplayGeometry } from "./validation-snapshot.mjs";

const makeSite = () => {
  const html = '<form data-vk-snapshot-form="top/form-0"><input data-vk-snapshot-field="top/form-0/field-0" type="email" name="email"></form>';
  const site = { url: "https://synthetic.invalid/login", finalUrl: "https://synthetic.invalid/login", scenario: "normative-fixture", step: "initial", htmlFile: "snapshot.html", snapshotHash: sha256(html), featuresSha256: "", page: { title: "Sign in", headings: [] }, forms: [{ formId: "top/form-0", fields: [{ fieldId: "top/form-0/field-0", formId: "top/form-0", index: 0, id: "", name: "email" }] }] };
  site.featuresSha256 = featureHash(site);
  return { site, html };
};
const label = () => ({ forms: [{ intent: "login", confidence: 1, fields: [{ index: 0, type: "email" }] }] });

describe("identités et traçabilité des captures (données normatives synthétiques)", () => {
  it("refuse la normalisation réparatrice d'une URL mal formée", () => {
    expect(() => siteKey({ url: " https://synthetic.invalid/", scenario: "a", step: "initial" })).toThrow();
  });
  it("ne fait pas collisionner deux scénarios du même domaine", () => {
    const { site } = makeSite();
    expect(siteKey(site)).not.toBe(siteKey({ ...site, url: "https://synthetic.invalid/signup" }));
    expect(siteKey(site)).not.toBe(siteKey({ ...site, step: "password" }));
  });
  it("refuse un HTML changé et les captures historiques non liées à un hash", () => {
    const { site, html } = makeSite();
    const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "vk-snapshot-test-"));
    writeFileSync(join(dir, site.htmlFile), html);
    expect(validateSnapshot(site, dir).html).toBe(html);
    writeFileSync(join(dir, site.htmlFile), html + "changed");
    expect(() => validateSnapshot(site, dir)).toThrow(/SHA/);
    expect(() => validateSnapshot({ ...site, snapshotHash: undefined }, dir)).toThrow(/binding/);
  });
  it("refuse un label parseError au lieu de le considérer déjà fait", () => {
    const { site } = makeSite();
    expect(() => bindLabels(site, { parseError: "invalid JSON" })).toThrow();
  });
  it("refuse tous champs manquants, indices hors bornes et indices de forme globale", () => {
    const { site } = makeSite();
    expect(() => bindLabels(site, { forms: [{ intent: "login", confidence: 1, fields: [] }] })).toThrow();
    expect(() => bindLabels(site, { forms: [{ intent: "login", confidence: 1, fields: [{ index: 1, type: "email" }] }] })).toThrow();
    expect(() => bindLabels(site, { forms: [{ intent: "login", confidence: 1, fields: [{ index: "0", type: "email" }] }] })).toThrow();
  });
  it("invalide les labels quand le snapshot change, malgré la même URL", () => {
    const { site } = makeSite();
    const labeled = { ...site, labels: bindLabels(site, label()) };
    expect(labelsAreCurrent(site, labeled)).toBe(true);
    expect(labelsAreCurrent({ ...site, snapshotHash: "c".repeat(64) }, labeled)).toBe(false);
    expect(() => validateLabelBinding({ ...site, featuresSha256: "d".repeat(64) }, labeled)).toThrow(/stale/);
  });
  it("ne choisit pas le premier champ homonyme de plusieurs formulaires", () => {
    const { site } = makeSite();
    const duplicate = { ...site, forms: [...site.forms, { formId: "top/form-1", fields: [{ fieldId: "top/form-1/field-0", formId: "top/form-1", index: 0, name: "email", id: "" }] }] };
    expect(() => scopedRuntime(duplicate, { hasHook: true, snapshotHash: duplicate.snapshotHash, featuresSha256: duplicate.featuresSha256, runtimeIntent: { type: "login" }, runtimeFields: [{ selector: 'name="email" id=""', type: "email" }] })).toThrow(/ambiguous/);
  });
  it("n'étend pas une prédiction page-best à tous les formulaires", () => {
    const { site } = makeSite();
    const multi = { ...site, forms: [...site.forms, { formId: "top/form-1", fields: [] }] };
    expect(scopedRuntime(multi, { hasHook: true, snapshotHash: multi.snapshotHash, featuresSha256: multi.featuresSha256, runtimeIntent: { type: "login" }, runtimeFields: [] }).forms).toEqual([]);
  });
  it("refuse un runtime issu d'un autre snapshot, même avec un hook présent", () => {
    const { site } = makeSite();
    expect(() => scopedRuntime(site, { hasHook: true, snapshotHash: "e".repeat(64), featuresSha256: site.featuresSha256, runtimeIntent: { type: "login" }, runtimeFields: [{ fieldId: "top/form-0/field-0", formId: "top/form-0", type: "email" }] })).toThrow(/snapshot/i);
  });
  it("traite les absences de hook comme des données manquantes, pas unknown", () => {
    const { site } = makeSite();
    expect(() => scopedRuntime(site, { hasHook: false, runtimeFields: [], runtimeIntent: { type: "unknown" } })).toThrow(/Missing/);
  });
});

describe("géométrie de replay explicitement synthétique", () => {
  it("conserve visible un champ ordinaire sans opacity explicite", () => {
    const dom = new JSDOM('<input id="visible">');
    installReplayGeometry(dom.window);
    expect(dom.window.document.getElementById("visible")!.getBoundingClientRect().width).toBe(120);
    dom.window.close();
  });
  it("ne révèle pas un password caché par un parent", () => {
    const dom = new JSDOM('<div style="display:none"><input type="password" id="hidden"></div>');
    installReplayGeometry(dom.window);
    expect(dom.window.document.getElementById("hidden")!.getBoundingClientRect().width).toBe(0);
    dom.window.close();
  });
  it("utilise les rectangles capturés et le marqueur de visibilité mesurée", () => {
    const dom = new JSDOM('<input data-vk-snapshot-field="f" data-vk-snapshot-visible="0">');
    installReplayGeometry(dom.window, new Map([["f", { x: 5, y: 5, width: 90, height: 20 }]]));
    expect(dom.window.document.querySelector("input")!.getBoundingClientRect().width).toBe(0);
    dom.window.close();
  });
});
