





















import { FathomRuleset, type FathomContext, type FathomRule, type FormIntent } from "./fathom";
import { asciiNormalize } from "./fathom";


export interface TrainingExample {
  name: string;
  url: string;
  title: string;
  headings: string[];
  buttonText: string;
  fields: Array<{
    name: string;
    type: string;
    autocomplete?: string;
    placeholder?: string;
    id?: string;
  }>;
  rememberMe: boolean;
  expectedIntent: FormIntent;
}

export interface TrainingSet {
  version: number;
  description: string;
  examples: TrainingExample[];
}

export interface ValidationReport {
  total: number;
  correct: number;
  incorrect: number;

  accuracy: number;

  perIntent: Record<
    FormIntent,
    {total: number;correct: number;accuracy: number;}>;


  misclassifications: Array<{
    name: string;
    expected: FormIntent;
    predicted: FormIntent;
    confidence: number;
    topRules: string[];
  }>;
}






export function exampleToContext(ex: TrainingExample): FathomContext {
  const headings = ex.headings.map(asciiNormalize).join(" | ");
  const buttonTexts = asciiNormalize(ex.buttonText);
  const pageTitle = asciiNormalize(ex.title);
  const pageUrl = asciiNormalize(ex.url);

  const passwordCount = ex.fields.filter(
    (f) => f.type?.toLowerCase() === "password"
  ).length;
  const textFieldCount = ex.fields.filter((f) =>
  ["text", "email", "tel", "number", "search"].includes(
    f.type?.toLowerCase() ?? ""
  )
  ).length;



  return {
    type: "",
    attrs: ex.fields.
    map((f) =>
    [f.name, f.id, f.placeholder].filter(Boolean).join(" ")
    ).
    join(" "),
    autocomplete: ex.fields.
    map((f) => f.autocomplete ?? "").
    filter(Boolean).
    join(" "),
    text: "",
    buttonTexts,
    pageTitle,
    pageUrl,
    headings,
    meta: "",
    passwordCount,
    textFieldCount,
    hasRememberMe: ex.rememberMe,
    hasOAuth: false
  };
}








export function validateAgainstTrainingSet(
rules: readonly FathomRule[],
trainingSet: TrainingSet)
: ValidationReport {
  const ruleset = new FathomRuleset().addAll(rules.slice());

  let correct = 0;
  const misclassifications: ValidationReport["misclassifications"] = [];
  const perIntent: ValidationReport["perIntent"] = {
    login: { total: 0, correct: 0, accuracy: 0 },
    signup: { total: 0, correct: 0, accuracy: 0 },
    changePassword: { total: 0, correct: 0, accuracy: 0 },
    checkout: { total: 0, correct: 0, accuracy: 0 },
    identity: { total: 0, correct: 0, accuracy: 0 },
    unknown: { total: 0, correct: 0, accuracy: 0 }
  };

  for (const ex of trainingSet.examples) {
    const ctx = exampleToContext(ex);
    const prediction = ruleset.predict(ctx);
    const isCorrect = prediction.type === ex.expectedIntent;
    if (isCorrect) correct++;
    perIntent[ex.expectedIntent].total++;
    if (isCorrect) perIntent[ex.expectedIntent].correct++;
    if (!isCorrect) {
      misclassifications.push({
        name: ex.name,
        expected: ex.expectedIntent,
        predicted: prediction.type,
        confidence: prediction.confidence,
        topRules: prediction.rulesHit.slice(0, 3).map((r) => r.name)
      });
    }
  }

  for (const k of Object.keys(perIntent) as FormIntent[]) {
    const p = perIntent[k];
    p.accuracy = p.total > 0 ? p.correct / p.total : 0;
  }

  const total = trainingSet.examples.length;
  return {
    total,
    correct,
    incorrect: total - correct,
    accuracy: total > 0 ? correct / total : 0,
    perIntent,
    misclassifications
  };
}





export function formatReport(report: ValidationReport): string {
  const lines: string[] = [];
  lines.push("");
  lines.push("┌─ Mini-Fathom validation report ────────────────────────");
  lines.push(`│ Total: ${report.total}, Correct: ${report.correct}, Accuracy: ${(report.accuracy * 100).toFixed(1)}%`);
  lines.push("│");
  lines.push("│ Per intent:");
  for (const [intent, p] of Object.entries(report.perIntent)) {
    if (p.total === 0) continue;
    const bar = "█".repeat(Math.round(p.accuracy * 20)) + "░".repeat(20 - Math.round(p.accuracy * 20));
    lines.push(`│   ${intent.padEnd(15)} ${bar} ${(p.accuracy * 100).toFixed(0)}%  (${p.correct}/${p.total})`);
  }
  if (report.misclassifications.length > 0) {
    lines.push("│");
    lines.push("│ Misclassifications:");
    for (const m of report.misclassifications) {
      lines.push(`│   ✗ ${m.name}`);
      lines.push(`│     expected: ${m.expected}, predicted: ${m.predicted} (${m.confidence}%)`);
      lines.push(`│     top rules: ${m.topRules.join(", ")}`);
    }
  } else {
    lines.push("│");
    lines.push("│ No misclassifications — all examples correctly classified.");
  }
  lines.push("└─────────────────────────────────────────────────────────");
  return lines.join("\n");
}