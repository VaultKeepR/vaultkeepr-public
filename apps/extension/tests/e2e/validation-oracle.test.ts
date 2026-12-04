import { describe, expect, it } from "vitest";
import { evaluateFill, summarizeFill } from "./validation-oracle.mjs";

const fields = (email: string, password: string, neighbour = "untouched") => ({
  e: { value: email, checked: null },
  p: { value: password, checked: null },
  n: { value: neighbour, checked: null }
});
const before = { fields: fields("", ""), targets: { "#email": "e", "#password": "p" }, touched: [] };
const complete = () => ({
  formType: "login",
  expect: { "#email": "user@test.com", "#password": "Secret123!" },
  before,
  after: { ...before, fields: fields("user@test.com", "Secret123!"), touched: ["e", "p"] },
  overlay: { kind: "login", visible: true, seen: true },
  entryClicked: true,
  errors: [] as string[]
});

describe("oracle de remplissage strict (observations synthétiques explicites)", () => {
  it("accepte le contrôle complet avec interaction attribuée à l'extension", () => {
    expect(evaluateFill(complete()).passed).toBe(true);
  });

  it("ne confond jamais un marqueur d'hôte avec une cible détectée", () => {
    const input = complete();
    input.overlay = { kind: "", visible: false, seen: false };
    input.entryClicked = false;
    input.after = before;
    const result = evaluateFill(input);
    expect(result.detected).toBe(false);
    expect(result.filled).toBe(false);
    expect(result.passed).toBe(false);
  });

  it("refuse un remplissage partiel même si la moitié des champs correspond", () => {
    const input = complete();
    input.after.fields = fields("user@test.com", "");
    expect(evaluateFill(input).passed).toBe(false);
    expect(evaluateFill(input).fieldMatch).toBe(false);
  });

  it("refuse une cible attendue absente au lieu de chercher un champ voisin", () => {
    const input = complete();
    input.after.targets = { "#email": "e" } as typeof before.targets;
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse le bon contenu obtenu sans clic utilisateur réellement observé", () => {
    const input = complete();
    input.entryClicked = false;
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse un autre type d'overlay même lorsque les valeurs correspondent", () => {
    const input = complete();
    input.overlay.kind = "identity";
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse toute modification d'un champ non ciblé", () => {
    const input = complete();
    input.after.fields = fields("user@test.com", "Secret123!", "leaked");
    expect(evaluateFill(input).passed).toBe(false);
    expect(evaluateFill(input).nonTargetChanges).toEqual(["n"]);
  });

  it("refuse de toucher puis restaurer un champ non ciblé", () => {
    const input = complete();
    input.after.touched = ["e", "p", "n"];
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("ne filtre pas les erreurs d'intégration React/chrome/null", () => {
    const input = complete();
    input.errors = ["React: chrome returned null"];
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse une iframe non observable plutôt que présumer ses non-cibles inchangées", () => {
    const input = complete();
    expect(evaluateFill({ ...input, before: { ...input.before, unobservedFrames: ["https://other.invalid/"] } }).passed).toBe(false);
  });

  it("interdit le wildcard historique __any__", () => {
    const input = complete();
    input.expect["#password"] = "__any__";
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse un dénominateur nul", () => {
    expect(() => summarizeFill([])).toThrow(/zero|aucun|vide/i);
  });

  const negative = () => ({
    formType: "unknown", expect: {}, before, after: before,
    overlay: { kind: "", visible: false, seen: false }, entryClicked: false, errors: [] as string[]
  });

  it("accepte uniquement une abstention négative effectivement observée", () => {
    const result = evaluateFill(negative());
    expect(result.passed).toBe(true);
    expect(result.abstained).toBe(true);
    expect(result.detected).toBe(false);
    expect(result.filled).toBe(false);
  });

  it("refuse un négatif qui a ouvert une suggestion, même refermée ensuite", () => {
    const input = negative();
    input.overlay.seen = true;
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse un négatif dont un email a été rempli", () => {
    const input = negative();
    input.after = { ...before, fields: fields("user@test.com", ""), touched: [] };
    expect(evaluateFill(input).passed).toBe(false);
  });

  it("refuse unknown par absence de toutes les observations", () => {
    expect(evaluateFill({ formType: "unknown", expect: {}, entryClicked: false }).passed).toBe(false);
  });

  it("valide la génération par égalité exacte au preview et à toutes les confirmations", () => {
    const input = complete();
    const value = "AbcdefGHIJK123!xyz78";
    const generated = { generatedFrom: "overlay-preview", length: 20 };
    const generatedInput = { ...input, formType: "signup", expect: { "#email": "user@test.com", "#password": generated },
      generatedValue: value, overlay: { kind: "signup", visible: true, seen: true },
      after: { ...input.after, fields: fields("user@test.com", value) } };
    expect(evaluateFill(generatedInput).passed).toBe(true);
    expect(evaluateFill({ ...generatedInput, generatedValue: "anything" }).passed).toBe(false);
    expect(evaluateFill({ ...generatedInput, after: { ...generatedInput.after, fields: fields("user@test.com", "Different123!Value789") } }).passed).toBe(false);
  });

  it("sépare les opportunités positives et les abstentions du dénominateur de fill", () => {
    const positiveResult = { site: "login", formType: "login", errors: [], ...evaluateFill(complete()) };
    const negativeResult = { site: "search", formType: "unknown", errors: [], ...evaluateFill(negative()) };
    expect(summarizeFill([positiveResult, negativeResult])).toMatchObject({ total: 2, positives: 1, negatives: 1, filled: 1, abstained: 1, matched: 2, failed: 0 });
  });
});
