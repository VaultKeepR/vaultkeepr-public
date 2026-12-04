



import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupDOM } from "../../../tests/helpers/dom-mock";
import { zIndexOverlay } from "./theme";

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com");
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("computeMaxZIndex", () => {
  it("returns at least zIndexOverlay on a plain page", async () => {
    const { computeMaxZIndex } = await import("./zindex");
    expect(computeMaxZIndex()).toBeGreaterThanOrEqual(zIndexOverlay);
  });

  it("returns a higher value when a page element raises its z-index", async () => {
    const el = document.createElement("div");
    el.style.position = "fixed";
    el.style.zIndex = "2147483647";
    document.body.appendChild(el);
    const { computeMaxZIndex } = await import("./zindex");
    expect(computeMaxZIndex()).toBeGreaterThanOrEqual(2147483647);
  });

  it("ignores non-fixed/sticky elements", async () => {
    const el = document.createElement("div");
    el.style.position = "static";
    el.style.zIndex = "999999";
    document.body.appendChild(el);
    const { computeMaxZIndex } = await import("./zindex");
    expect(computeMaxZIndex()).toBe(zIndexOverlay);
  });

  it("ignores elements with non-numeric z-index", async () => {
    const el = document.createElement("div");
    el.style.position = "fixed";
    el.style.zIndex = "auto";
    document.body.appendChild(el);
    const { computeMaxZIndex } = await import("./zindex");
    expect(computeMaxZIndex()).toBe(zIndexOverlay);
  });
});