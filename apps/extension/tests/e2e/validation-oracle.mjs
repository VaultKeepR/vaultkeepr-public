// Acceptance logic only: this module never writes values into a page.
const sameState = (a, b) => !!a && !!b && a.value === b.value && a.checked === b.checked;

export function evaluateFill(input) {
  const { formType, expect = {}, before, after, overlay, entryClicked, errors = [], generatedValue } = input;
  const issues = [];
  const entries = Object.entries(expect);
  const targetIds = new Set();
  let matchedFieldCount = 0;
  if (!before?.fields || !after?.fields || !before?.targets || !after?.targets) {
    issues.push("Missing field observation");
  }
  if (before?.unobservedFrames?.length || after?.unobservedFrames?.length) issues.push("Unobserved iframe fields: cannot assert non-target isolation");
  for (const [selector, expected] of entries) {
    const id = before?.targets?.[selector];
    if (!id || after?.targets?.[selector] !== id || !after.fields[id]) {
      issues.push(`Missing or replaced required field: ${selector}`);
      continue;
    }
    targetIds.add(id);
    const actual = after.fields[id].value;
    let wanted = expected;
    if (expected && typeof expected === "object" && expected.generatedFrom === "overlay-preview") {
      // Exact agreement with a value read from the generator UI before clicking Fill.
      // A random non-empty string is not a generated-password oracle.
      const length = expected.length;
      if (!Number.isInteger(length) || length < 8 || length > 64 || typeof generatedValue !== "string" ||
          generatedValue.length !== length || !/[a-z]/.test(generatedValue) || !/[A-Z]/.test(generatedValue) ||
          !/[0-9]/.test(generatedValue) || !/[^a-zA-Z0-9]/.test(generatedValue)) {
        issues.push(`Missing or invalid controlled generation: ${selector}`);
        continue;
      }
      wanted = generatedValue;
    }
    if (typeof wanted !== "string" || wanted.length === 0 || wanted === "__any__") {
      issues.push(`Invalid expectation: ${selector}`);
    } else if (actual === wanted) {
      matchedFieldCount++;
    } else {
      issues.push(`Required value mismatch: ${selector}`);
    }
  }
  const nonTargetChanges = new Set();
  const ids = new Set([...Object.keys(before?.fields || {}), ...Object.keys(after?.fields || {})]);
  for (const id of ids) {
    if (!targetIds.has(id) && !sameState(before?.fields?.[id], after?.fields?.[id])) nonTargetChanges.add(id);
  }
  for (const id of after?.touched || []) {
    if (!targetIds.has(id)) nonTargetChanges.add(id);
  }
  if (nonTargetChanges.size) issues.push("Non-target field changed or touched");
  const negative = formType === "unknown";
  const detected = !negative && overlay?.kind === formType && overlay?.visible === true;
  const filled = !negative && entries.length > 0 && matchedFieldCount === entries.length;
  const fieldMatch = negative ? nonTargetChanges.size === 0 && issues.length === 0 : filled && nonTargetChanges.size === 0;
  if (negative) {
    if (entries.length) issues.push("Negative fixture must not expect filled values");
    if (!overlay || typeof overlay.seen !== "boolean") issues.push("Missing overlay abstention observation");
    if (overlay?.seen || overlay?.visible || entryClicked) issues.push("Negative fixture opened or clicked an overlay");
    if (!Object.keys(before?.fields || {}).length) issues.push("Negative fixture has zero observed fields");
  } else {
    if (!entries.length) issues.push("Positive fixture has zero required fields");
    if (!detected) issues.push("Expected visible overlay absent or wrong kind (a host is not a detection)");
    if (!entryClicked) issues.push("No trusted mouse click on the expected overlay action");
  }
  issues.push(...errors);
  return {
    detected, filled, fieldMatch, entryClicked: entryClicked === true, abstained: negative && issues.length === 0,
    expectedKeyCount: entries.length, matchedFieldCount,
    nonTargetChanges: [...nonTargetChanges], issues,
    passed: issues.length === 0
  };
}

export function summarizeFill(results, expectedTotal = results.length) {
  if (!results.length) throw new Error("Zero evaluated fixtures");
  if (!Number.isInteger(expectedTotal) || results.length !== expectedTotal) throw new Error("Missing fixture results");
  if (new Set(results.map(r => r.site)).size !== results.length) throw new Error("Duplicate fixture results");
  const positive = results.filter(r => r.formType !== "unknown");
  const negative = results.filter(r => r.formType === "unknown");
  return {
    total: results.length, positives: positive.length, negatives: negative.length,
    detected: positive.filter(r => r.detected).length,
    entryClicks: positive.filter(r => r.entryClicked).length,
    filled: positive.filter(r => r.filled && r.fieldMatch).length,
    matched: results.filter(r => r.passed).length,
    abstained: negative.filter(r => r.abstained && r.passed).length,
    errors: results.filter(r => r.errors?.length || r.issues?.length).length,
    failed: results.filter(r => !r.passed).length
  };
}
