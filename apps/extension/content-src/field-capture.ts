











import { querySelectorAllDeep } from "./dom-query";
import {
  isTrulyVisible,
  getAssociatedLabelText,
  getLabelTopText,
  getLabelLeftText } from
"./login-detect";
import { validateScoring } from "./scoring-training";

import { logger } from "@vaultkeepr/logger";
export interface CapturedField {
  tagName: string;
  type: string;
  name: string;
  id: string;
  autocomplete: string;
  placeholder: string;
  ariaLabel: string;
  labelText: string;
  labelTopText: string;
  labelLeftText: string;

  currentValue: string;

  visible: boolean;

  inIframe: boolean;

  inShadowRoot: boolean;

  formInfo: string;
}

export interface PageCapture {
  url: string;
  domain: string;
  timestamp: string;
  fields: CapturedField[];

  totalFields: number;

  visibleFields: number;
}





export function capturePageFields(): PageCapture {
  const allFields = querySelectorAllDeep<HTMLElement>(
    "input, textarea, select"
  );
  const fields: CapturedField[] = [];

  for (const el of allFields) {
    const inp = el as HTMLInputElement;
    const tag = el.tagName.toLowerCase();
    const type = (inp.type || "").toLowerCase();


    if (
    type === "hidden" ||
    type === "submit" ||
    type === "button" ||
    type === "image")

    continue;

    const visible = isTrulyVisible(el);
    const inShadow = el.getRootNode() instanceof ShadowRoot;

    let formInfo = "";
    const form = el.closest("form");
    if (form) {
      formInfo = [
      form.id ? `id=${form.id}` : "",
      form.action ?
      `action=${new URL(form.action, window.location.href).pathname}` :
      "",
      form.name ? `name=${form.name}` : ""].

      filter(Boolean).
      join(" ");
    }

    fields.push({
      tagName: tag,
      type,
      name: inp.name || "",
      id: inp.id || "",
      autocomplete: inp.autocomplete || "",
      placeholder: inp.placeholder || "",
      ariaLabel: inp.getAttribute("aria-label") || "",
      labelText: getAssociatedLabelText(inp),
      labelTopText: getLabelTopText(el),
      labelLeftText: getLabelLeftText(el),
      currentValue:
      tag === "select" ?
      (el as HTMLSelectElement).selectedOptions?.[0]?.text || "" :
      inp.value || "",
      visible,
      inIframe: window !== window.top,
      inShadowRoot: inShadow,
      formInfo
    });
  }

  const capture: PageCapture = {
    url: window.location.href,
    domain: window.location.hostname,
    timestamp: new Date().toISOString(),
    fields,
    totalFields: allFields.length,
    visibleFields: fields.filter((f) => f.visible).length
  };

  return capture;
}





export function formatAsTrainingData(capture: PageCapture): string {
  const entries = capture.fields.
  filter((f) => f.visible).
  map((f) => {
    const attrs: Record<string, string> = {};
    if (f.tagName !== "input") attrs.tagName = f.tagName;
    if (f.type) attrs.type = f.type;
    if (f.name) attrs.name = f.name;
    if (f.id) attrs.id = f.id;
    if (f.autocomplete) attrs.autocomplete = f.autocomplete;
    if (f.placeholder) attrs.placeholder = f.placeholder;
    if (f.ariaLabel) attrs.ariaLabel = f.ariaLabel;
    if (f.labelText) attrs.labelText = f.labelText;

    return `  { label: "${capture.domain}: ${f.name || f.id || f.type}", attrs: ${JSON.stringify(attrs)}, expected: "TODO" },`;
  });

  return `// ═══ ${capture.domain} (captured ${capture.timestamp.split("T")[0]}) ═══\n${entries.join("\n")}`;
}





export function installFieldCapture(): void {
  (window as any).__vk_captureFields = () => {
    const capture = capturePageFields();
    const training = formatAsTrainingData(capture);

    console.group(`🔍 VaultKeepR Field Capture — ${capture.domain}`);
    logger.debug(
      `Found ${capture.visibleFields} visible fields (${capture.totalFields} total)`
    );
    logger.debug("Raw capture:", capture);
    logger.debug("\n📋 Training data (copy/paste into test-scoring.mjs):\n");
    logger.debug(training);
    console.groupEnd();


    try {
      navigator.clipboard.writeText(training).then(() => {
        logger.debug("✅ Training data copied to clipboard!");
      });
    } catch {}

    return capture;
  };

  (window as any).__vk_validateScoring = () => {
    const report = validateScoring();
    const pct = (report.accuracy * 100).toFixed(1);
    console.group(
      `VaultKeepR Scoring Validation — ${pct}% (${report.passed}/${report.total})`
    );
    logger.debug(
      `Passed: ${report.passed}, Failed: ${report.failed}, Total: ${report.total}`
    );
    logger.debug("\nPer-category breakdown:");
    for (const [cat, stats] of Object.entries(report.categories)) {
      const catPct =
      stats.total > 0 ? (stats.passed / stats.total * 100).toFixed(1) : "-";
      logger.debug(`  ${cat}: ${stats.passed}/${stats.total} (${catPct}%)`);
    }
    if (report.failures.length > 0) {
      logger.debug("\nFailures:");
      for (const f of report.failures) {
        logger.debug(
          `  [${f.sample.site}] ${f.sample.label}: expected="${f.expected}", got="${f.got}"`,
          f.detectors
        );
      }
    }
    logger.debug("\nRaw report:", report);
    console.groupEnd();
    try {
      navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    } catch {}
    return report;
  };

  (window as any).__vk_captureFieldsJSON = () => {
    const capture = capturePageFields();
    const json = JSON.stringify(capture, null, 2);
    logger.debug(json);
    try {
      navigator.clipboard.writeText(json);
    } catch {}
    return capture;
  };
}