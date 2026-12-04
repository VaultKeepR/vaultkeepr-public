


import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(
    `<html><body>
      <input type="text" name="email" id="email" autocomplete="username" placeholder="Email" />
      <input type="password" name="password" id="password" placeholder="Password" />
      <input type="hidden" name="csrf" value="abc" />
      <select name="country"><option>France</option></select>
    </body></html>`,
    "https://example.com"
  );
});

describe("content-src/field-capture.ts", () => {
  it("capturePageFields returns a PageCapture with correct structure", async () => {
    const { capturePageFields } = await import("../../content-src/field-capture");
    const capture = capturePageFields();
    expect(capture.url).toBe("https://example.com/");
    expect(capture.domain).toBe("example.com");
    expect(capture.timestamp).toBeTruthy();
    expect(Array.isArray(capture.fields)).toBe(true);
    expect(typeof capture.totalFields).toBe("number");
    expect(typeof capture.visibleFields).toBe("number");
  });

  it("capturePageFields skips hidden/submit/button fields", async () => {
    const { capturePageFields } = await import("../../content-src/field-capture");
    const capture = capturePageFields();
    const types = capture.fields.map((f) => f.type);
    expect(types).not.toContain("hidden");
  });

  it("capturePageFields captures visible inputs", async () => {
    const { capturePageFields } = await import("../../content-src/field-capture");
    const capture = capturePageFields();
    const names = capture.fields.map((f) => f.name);
    expect(names).toContain("email");
    expect(names).toContain("password");
  });

  it("formatAsTrainingData returns formatted string", async () => {
    const { capturePageFields, formatAsTrainingData } = await import("../../content-src/field-capture");
    const capture = capturePageFields();
    const output = formatAsTrainingData(capture);
    expect(output).toContain("example.com");
    expect(output).toContain("captured");
    expect(typeof output).toBe("string");
  });

  it("formatAsTrainingData only includes visible fields", async () => {
    const { capturePageFields, formatAsTrainingData } = await import("../../content-src/field-capture");
    const capture = capturePageFields();

    const output = formatAsTrainingData(capture);
    expect(output).not.toContain("csrf");
  });

  it("installFieldCapture attaches __vk_captureFields to window", async () => {
    const { installFieldCapture } = await import("../../content-src/field-capture");
    installFieldCapture();
    expect(typeof (window as any).__vk_captureFields).toBe("function");
    expect(typeof (window as any).__vk_validateScoring).toBe("function");
    expect(typeof (window as any).__vk_captureFieldsJSON).toBe("function");
  });

  it("__vk_captureFields returns a PageCapture", async () => {
    const { installFieldCapture } = await import("../../content-src/field-capture");
    installFieldCapture();
    const result = (window as any).__vk_captureFields();
    expect(result.url).toBeDefined();
    expect(result.fields).toBeDefined();
    expect(result.totalFields).toBeGreaterThanOrEqual(0);
  });

  it("CapturedField interface fields are populated", async () => {
    const { capturePageFields } = await import("../../content-src/field-capture");
    const capture = capturePageFields();
    const emailField = capture.fields.find((f) => f.name === "email");
    expect(emailField).toBeDefined();
    expect(emailField!.tagName).toBe("input");
    expect(emailField!.type).toBe("text");
    expect(emailField!.id).toBe("email");
    expect(emailField!.autocomplete).toBe("username");
    expect(emailField!.placeholder).toBe("Email");
    expect(typeof emailField!.visible).toBe("boolean");
    expect(typeof emailField!.inIframe).toBe("boolean");
    expect(typeof emailField!.inShadowRoot).toBe("boolean");
  });
});