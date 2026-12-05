import { siteKey, validateSnapshot, validateLabelBinding, scopedRuntime } from "./validation-snapshot.mjs";

export function normalizeFieldType(type) {
  const aliases = {
    "password-current": "currentPassword", "password-new": "newPassword", "password-confirm": "newPassword",
    "current-password": "currentPassword", "new-password": "newPassword",
    "identity-firstname": "firstName", "identity-lastname": "lastName", "identity-fullname": "fullName", "identity-phone": "phone", "identity-address": "address", "identity-address2": "address2", "identity-city": "city", "identity-zip": "zip", "identity-state": "state", "identity-country": "country", "identity-company": "company", "identity-civility": "civility", "identity-email": "email", "identity-birthdate": "birthDate",
    "card-number": "cardNumber", "card-expiry": "cardExpiry", "card-expirymonth": "cardExpiry", "card-expiryyear": "cardExpiry", "card-cvv": "cardCvv", "card-holdername": "cardHolder",
    onetimecode: "oneTimeCode", otp: "oneTimeCode", totp: "oneTimeCode"
  };
  return aliases[type] || type;
}
const negativeTypes = new Set(["ignore", "captcha", "unknown"]);
const abstentionTypes = new Set(["ignore", "captcha", "unknown", "search"]);
const addConfusion = (matrix, expected, actual) => {
  matrix[expected] ||= {};
  matrix[expected][actual] = (matrix[expected][actual] || 0) + 1;
};
export function precisionRecall(matrix) {
  const classes = new Set([...Object.keys(matrix), ...Object.values(matrix).flatMap(row => Object.keys(row))]);
  return Object.fromEntries([...classes].sort().map(type => {
    const tp = matrix[type]?.[type] || 0;
    const actual = [...classes].reduce((sum, expected) => sum + (matrix[expected]?.[type] || 0), 0);
    const expected = Object.values(matrix[type] || {}).reduce((sum, count) => sum + count, 0);
    return [type, { tp, predicted: actual, expected, precision: actual ? tp / actual : null, recall: expected ? tp / expected : null }];
  }));
}

/** @param {any} captured @param {any} labeled @param {{dir?: string, minConfidence?: number, threshold?: number}} [options] */
export function compareRuntime(captured, labeled, { dir, minConfidence = 0.5, threshold = 1 } = {}) {
  if (!Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1 || !Number.isFinite(threshold) || threshold <= 0 || threshold > 1) throw new Error("Invalid confidence/accuracy threshold");
  if (!Array.isArray(captured?.results) || !Array.isArray(labeled?.results)) throw new Error("Missing capture/label results");
  const errors = [], rows = [], labels = new Map(), seen = new Set(), optedOutSites = new Set();
  const runtime = { intentMatch: 0, totalIntents: 0, eligibleIntents: 0, fieldMatch: 0, exactFieldMatch: 0, fieldMismatch: 0, totalFields: 0, eligibleFields: 0, negativeFields: 0, negativeAbstained: 0, falsePositiveFields: 0, optedOutTotal: 0, sitesWithOptOut: 0, intentConfusion: {}, fieldConfusion: {} };
  const missing = { snapshotsOrBindings: 0, labels: 0, hooks: 0, runtimeIntents: 0, runtimeFields: 0, lowConfidenceForms: 0 };
  for (const lab of labeled.results) {
    try {
      const key = siteKey(lab);
      if (labels.has(key)) throw new Error("Duplicate URL/scenario/step label key");
      labels.set(key, lab);
    } catch (error) { errors.push({ kind: "label-identity", url: lab.url, error: error.message }); }
  }
  for (const [kind, data] of [["capture", captured], ["labels", labeled]]) {
    if (data.totalSites !== undefined && data.totalSites !== data.results.length) errors.push({ kind: `${kind}-declared-count`, declared: data.totalSites, enumerated: data.results.length });
  }
  let sitesWithHook = 0, sitesEvaluated = 0;
  for (const site of captured.results) {
    if (site.runtime?.hasHook === true && !site.runtime.error) sitesWithHook++; else missing.hooks++;
    let key, truth, prediction;
    try {
      key = siteKey(site);
      if (seen.has(key)) throw new Error("Duplicate URL/scenario/step capture key");
      seen.add(key);
      validateSnapshot(site, dir);
    } catch (error) {
      missing.snapshotsOrBindings++;
      errors.push({ kind: "snapshot", url: site.url, error: error.message });
      continue;
    }
    try { truth = validateLabelBinding(site, labels.get(key)); }
    catch (error) { missing.labels++; errors.push({ kind: "labels", url: site.url, error: error.message }); continue; }
    try { prediction = scopedRuntime(site, site.runtime); }
    catch (error) { errors.push({ kind: "runtime", url: site.url, error: error.message }); prediction = { forms: [], runtimeFields: [] }; }
    sitesEvaluated++;
    for (const formLabel of truth.forms) {
      if (formLabel.confidence < minConfidence) { missing.lowConfidenceForms++; continue; }
      runtime.eligibleIntents++;
      const intents = prediction.forms.filter(form => form.formId === formLabel.formId);
      if (intents.length !== 1 || typeof intents[0].intent !== "string") {
        missing.runtimeIntents++;
        errors.push({ kind: "missing-runtime-intent", url: site.url, formId: formLabel.formId });
      } else {
        runtime.totalIntents++;
        const actual = intents[0].intent;
        if (actual === formLabel.intent) runtime.intentMatch++;
        else errors.push({ kind: "intent-mismatch", url: site.url, formId: formLabel.formId, expected: formLabel.intent, actual });
        addConfusion(runtime.intentConfusion, formLabel.intent, actual);
      }
      for (const fieldLabel of formLabel.fields) {
        runtime.eligibleFields++;
        const predictions = prediction.runtimeFields.filter(field => field.formId === formLabel.formId && field.fieldId === fieldLabel.fieldId);
        if (predictions.length !== 1 || !predictions[0].type) {
          missing.runtimeFields++;
          errors.push({ kind: "missing-runtime-field", url: site.url, formId: formLabel.formId, fieldId: fieldLabel.fieldId });
          continue; // Absence is not an explicit unknown prediction.
        }
        const field = predictions[0], actual = normalizeFieldType(field.type), expected = fieldLabel.type;
        runtime.totalFields++;
        if (field.optedOut === true) { runtime.optedOutTotal++; optedOutSites.add(key); }
        if (actual === expected) runtime.exactFieldMatch++;
        const isNegative = negativeTypes.has(expected);
        const abstained = field.optedOut === true || abstentionTypes.has(actual);
        const matched = isNegative ? abstained : actual === expected && field.optedOut !== true;
        if (isNegative) { runtime.negativeFields++; if (abstained) runtime.negativeAbstained++; else runtime.falsePositiveFields++; }
        if (matched) runtime.fieldMatch++;
        else { runtime.fieldMismatch++; errors.push({ kind: "field-mismatch", url: site.url, formId: formLabel.formId, fieldId: fieldLabel.fieldId, expected, actual, optedOut: field.optedOut }); }
        addConfusion(runtime.fieldConfusion, expected, actual);
      }
    }
    rows.push({ url: site.url, scenario: site.scenario, step: site.step, snapshotHash: site.snapshotHash, forms: truth.forms.length, fields: truth.forms.reduce((sum, form) => sum + form.fields.length, 0) });
  }
  runtime.sitesWithOptOut = optedOutSites.size;
  runtime.intentAccuracy = runtime.totalIntents ? runtime.intentMatch / runtime.totalIntents : null;
  runtime.fieldAccuracy = runtime.totalFields ? runtime.fieldMatch / runtime.totalFields : null;
  runtime.intentPR = precisionRecall(runtime.intentConfusion);
  runtime.fieldPR = precisionRecall(runtime.fieldConfusion);
  const complete = Object.values(missing).every(count => count === 0) && !errors.some(error => !["intent-mismatch", "field-mismatch"].includes(error.kind));
  const passed = complete && captured.results.length > 0 && runtime.totalIntents > 0 && runtime.totalFields > 0 && runtime.intentAccuracy >= threshold && runtime.fieldAccuracy >= threshold;
  return { passed, summary: { runtime: { ...runtime, intentAccuracy: runtime.intentAccuracy === null ? null : runtime.intentAccuracy * 100, fieldAccuracy: runtime.fieldAccuracy === null ? null : runtime.fieldAccuracy * 100 }, sitesAnalyzed: captured.results.length, sitesEvaluated, sitesWithHook, missing, complete, threshold }, errors, rows,
    scope: "Stored, hash-bound runtime predictions versus labels; NOT live fill success or user incidence" };
}
