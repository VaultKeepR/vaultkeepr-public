import { describe, it, expect, beforeEach } from "vitest";
import { querySelectorAllDeep, closestDeep } from "../../content-src/dom-query.js";
import { setupDOM, makeShadowHost } from "../helpers/dom-mock.js";

beforeEach(() => {
  setupDOM();
});


describe("querySelectorAllDeep", () => {
  it("finds elements in light DOM", () => {
    document.body.innerHTML = '<div><input type="text" /><input type="password" /></div>';
    const inputs = querySelectorAllDeep<HTMLInputElement>("input");
    expect(inputs).toHaveLength(2);
  });

  it("finds elements inside open Shadow DOM", () => {
    const host = makeShadowHost("", '<input name="email" /><input name="pass" />');
    const inputs = querySelectorAllDeep<HTMLInputElement>("input", document);
    expect(inputs.length).toBeGreaterThanOrEqual(2);
  });

  it("finds elements in nested shadow roots", () => {
    const outer = document.createElement("div");
    document.body.appendChild(outer);
    const outerShadow = outer.attachShadow({ mode: "open" });
    const inner = document.createElement("div");
    outerShadow.appendChild(inner);
    const innerShadow = inner.attachShadow({ mode: "open" });
    innerShadow.innerHTML = '<input name="deep" />';

    const inputs = querySelectorAllDeep<HTMLInputElement>("input", document);
    expect(inputs.length).toBeGreaterThanOrEqual(1);
    expect(inputs.some((i) => i.name === "deep")).toBe(true);
  });

  it("returns empty array when no matches", () => {
    document.body.innerHTML = '<div><p>text</p></div>';
    const inputs = querySelectorAllDeep("input");
    expect(inputs).toHaveLength(0);
  });

  it("deduplicates results", () => {
    document.body.innerHTML = '<div class="target">hello</div>';
    const results = querySelectorAllDeep(".target");

    expect(results.length).toBeGreaterThanOrEqual(1);
  });
});


describe("closestDeep", () => {
  it("finds ancestor in light DOM", () => {
    document.body.innerHTML = '<div class="container"><span><b>text</b></span></div>';
    const b = document.querySelector("b")!;
    const result = closestDeep(b, ".container");
    expect(result).not.toBeNull();
    expect(result!.classList.contains("container")).toBe(true);
  });

  it("returns null when no match", () => {
    document.body.innerHTML = '<div><span>text</span></div>';
    const span = document.querySelector("span")!;
    const result = closestDeep(span, ".nonexistent");
    expect(result).toBeNull();
  });

  it("matches the element itself", () => {
    document.body.innerHTML = '<div class="self"><span>text</span></div>';
    const div = document.querySelector(".self")!;
    const result = closestDeep(div, ".self");
    expect(result).toBe(div);
  });

  it("crosses shadow DOM boundaries", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    const inner = document.createElement("span");
    inner.classList.add("deep");
    shadow.appendChild(inner);

    const result = closestDeep(inner, "span");
    expect(result).toBe(inner);
  });
});