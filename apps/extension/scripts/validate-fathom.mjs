













import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { register } from "node:module";


const __dirname = dirname(fileURLToPath(import.meta.url));
const TSCONFIG_PATH = join(__dirname, "..", "tsconfig.json");
const RULES_PATH = join(
  __dirname,
  "..",
  "content-src",
  "v3",
  "detection"
);
const TRAINING_SET_PATH = join(RULES_PATH, "training-set.json");




const trainingSet = JSON.parse(readFileSync(TRAINING_SET_PATH, "utf-8"));






import { FathomRuleset } from "../content-src/v3/detection/fathom.ts";
import { DEFAULT_RULES } from "../content-src/v3/detection/rules.ts";
import {
  validateAgainstTrainingSet,
  formatReport } from
"../content-src/v3/detection/validate.ts";

const ACCURACY_THRESHOLD = 0.9;

const report = validateAgainstTrainingSet(DEFAULT_RULES, trainingSet);
console.log(formatReport(report));

if (report.accuracy < ACCURACY_THRESHOLD) {
  console.error(
    `\n[FAIL] accuracy ${(report.accuracy * 100).toFixed(1)}% < ${(ACCURACY_THRESHOLD * 100).toFixed(0)}% threshold`
  );
  process.exit(1);
}

console.log(
  `\n[OK] accuracy ${(report.accuracy * 100).toFixed(1)}% >= ${(ACCURACY_THRESHOLD * 100).toFixed(0)}% threshold`
);
process.exit(0);