







import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";
import type { LoginPair } from "./login-detect";

describe("active-pair (Fix #17)", () => {
  beforeEach(() => {
    setupDOM();
  });

  function makePair(
  form: HTMLFormElement,
  username?: HTMLInputElement,
  password?: HTMLInputElement,
  score = 100)
  : LoginPair {
    return { form, usernameInput: username ?? null, passwordInput: password ?? null, score };
  }

  it("getActivePair() / getActiveForm() default to null", async () => {
    const { getActivePair, getActiveForm, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    expect(getActivePair()).toBeNull();
    expect(getActiveForm()).toBeNull();
  });

  it("setActivePair(pair) stores the pair and its form", async () => {
    const { setActivePair, getActivePair, getActiveForm, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    const username = makeInput({ type: "email", name: "email" }, form);
    const password = makeInput({ type: "password", name: "password" }, form);
    const pair = makePair(form, username, password, 100);
    setActivePair(pair);
    expect(getActivePair()).toBe(pair);
    expect(getActiveForm()).toBe(form);
  });

  it("setActivePair(null) clears the pair but keeps the form (multi-step flows)", async () => {
    const { setActivePair, getActivePair, getActiveForm, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    setActivePair(makePair(form, undefined, undefined, 50));
    expect(getActivePair()).not.toBeNull();
    setActivePair(null);
    expect(getActivePair()).toBeNull();

    expect(getActiveForm()).toBe(form);
  });

  it("setActivePair(pair) does NOT fire form listener when form unchanged", async () => {
    const { setActivePair, onActiveFormChange, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    setActivePair(makePair(form));
    const listener = vi.fn();
    onActiveFormChange(listener);
    listener.mockClear();
    setActivePair(makePair(form, undefined, undefined, 50));
    expect(listener).not.toHaveBeenCalled();
  });

  it("setActivePair(pair) fires form listener when form changes", async () => {
    const { setActivePair, onActiveFormChange, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const formA = document.createElement("form");
    document.body.appendChild(formA);
    const formB = document.createElement("form");
    document.body.appendChild(formB);
    setActivePair(makePair(formA));
    const listener = vi.fn();
    onActiveFormChange(listener);
    setActivePair(makePair(formB));
    expect(listener).toHaveBeenCalledWith(formB);
  });

  it("onActivePairChange fires immediately with current value", async () => {
    const { setActivePair, onActivePairChange, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    setActivePair(makePair(form));
    const listener = vi.fn();
    onActivePairChange(listener);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ form }));
  });

  it("onActivePairChange listener is invoked on setActivePair()", async () => {
    const { setActivePair, onActivePairChange, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const listener = vi.fn();
    onActivePairChange(listener);
    listener.mockClear();
    const form = document.createElement("form");
    document.body.appendChild(form);
    const pair = makePair(form, undefined, undefined, 50);
    setActivePair(pair);
    expect(listener).toHaveBeenCalledWith(pair);
  });

  it("listener errors do not break the state machine", async () => {
    const { setActivePair, onActivePairChange, onActiveFormChange, __resetActivePair } =
    await import("./active-pair");
    __resetActivePair();
    const bad1 = vi.fn(() => {
      throw new Error("boom1");
    });
    const bad2 = vi.fn(() => {
      throw new Error("boom2");
    });
    onActivePairChange(bad1);
    onActiveFormChange(bad2);
    const form = document.createElement("form");
    document.body.appendChild(form);
    expect(() => setActivePair(makePair(form))).not.toThrow();
  });

  it("setActiveForm(form) does NOT clear active pair if it matches the form", async () => {
    const { setActivePair, setActiveForm, getActivePair, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    const pair = makePair(form);
    setActivePair(pair);
    setActiveForm(form);
    expect(getActivePair()).toBe(pair);
  });

  it("setActiveForm(form) clears active pair when form changes", async () => {
    const { setActivePair, setActiveForm, getActivePair, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const formA = document.createElement("form");
    document.body.appendChild(formA);
    const formB = document.createElement("form");
    document.body.appendChild(formB);
    setActivePair(makePair(formA));
    expect(getActivePair()).not.toBeNull();
    setActiveForm(formB);
    expect(getActivePair()).toBeNull();
  });

  it("getFormOfElement() walks up the DOM tree", async () => {
    const { getFormOfElement, __resetActivePair } = await import("./active-pair");
    __resetActivePair();
    const form = document.createElement("form");
    const div = document.createElement("div");
    form.appendChild(div);
    document.body.appendChild(form);
    const input = makeInput({ type: "text" }, div);
    expect(getFormOfElement(input)).toBe(form);
  });

  it("getFormOfElement() returns null when no form ancestor", async () => {
    const { getFormOfElement, __resetActivePair } = await import("./active-pair");
    __resetActivePair();
    const input = makeInput({ type: "text" });
    expect(getFormOfElement(input)).toBeNull();
  });

  it("getFormOfElement(null) returns null", async () => {
    const { getFormOfElement, __resetActivePair } = await import("./active-pair");
    __resetActivePair();
    expect(getFormOfElement(null)).toBeNull();
  });

  it("unsubscribe stops future notifications", async () => {
    const { setActivePair, onActivePairChange, __resetActivePair } = await import(
      "./active-pair"
    );
    __resetActivePair();
    const listener = vi.fn();
    const unsub = onActivePairChange(listener);
    listener.mockClear();
    unsub();
    const form = document.createElement("form");
    document.body.appendChild(form);
    setActivePair(makePair(form));
    expect(listener).not.toHaveBeenCalled();
  });

  it("setActivePairFromAnchor(anchor) sets the form when anchor is in a form", async () => {
    const {
      setActivePairFromAnchor,
      getActiveForm,
      getActivePair,
      __resetActivePair
    } = await import("./active-pair");
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    const username = makeInput({ type: "email", name: "email" }, form);
    const password = makeInput({ type: "password", name: "password" }, form);
    const expectedPair = makePair(form, username, password, 100);
    const findPairForAnchor = vi.fn().mockReturnValue(expectedPair);
    setActivePairFromAnchor(username, findPairForAnchor);
    expect(getActiveForm()).toBe(form);
    expect(getActivePair()).toBe(expectedPair);
    expect(findPairForAnchor).toHaveBeenCalledWith(username);
  });

  it("setActivePairFromAnchor(anchor) sets the form but null pair when no pair found (multi-step)", async () => {
    const {
      setActivePairFromAnchor,
      getActiveForm,
      getActivePair,
      __resetActivePair
    } = await import("./active-pair");
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    const username = makeInput({ type: "email", name: "email" }, form);
    const findPairForAnchor = vi.fn().mockReturnValue(null);
    setActivePairFromAnchor(username, findPairForAnchor);
    expect(getActiveForm()).toBe(form);
    expect(getActivePair()).toBeNull();
  });

  it("setActivePairFromAnchor(null) clears both form and pair", async () => {
    const {
      setActivePair,
      setActivePairFromAnchor,
      getActiveForm,
      getActivePair,
      __resetActivePair
    } = await import("./active-pair");
    __resetActivePair();
    const form = document.createElement("form");
    document.body.appendChild(form);
    setActivePair(makePair(form));
    setActivePairFromAnchor(null, () => null);
    expect(getActiveForm()).toBeNull();
    expect(getActivePair()).toBeNull();
  });

  it("setActivePairFromAnchor swaps active form on multi-form page", async () => {
    const {
      setActivePairFromAnchor,
      getActiveForm,
      getActivePair,
      onActiveFormChange,
      __resetActivePair
    } = await import("./active-pair");
    __resetActivePair();
    const formA = document.createElement("form");
    document.body.appendChild(formA);
    const formB = document.createElement("form");
    document.body.appendChild(formB);
    const inputA = makeInput({ type: "email" }, formA);
    const inputB = makeInput({ type: "email" }, formB);
    const pairA = makePair(formA, inputA, undefined, 80);
    const pairB = makePair(formB, inputB, undefined, 90);
    const findPairForAnchor = vi.fn((a: HTMLInputElement) =>
    a === inputA ? pairA : a === inputB ? pairB : null
    );
    const listener = vi.fn();
    onActiveFormChange(listener);

    setActivePairFromAnchor(inputA, findPairForAnchor);
    expect(getActiveForm()).toBe(formA);
    expect(getActivePair()).toBe(pairA);
    expect(listener).toHaveBeenLastCalledWith(formA);

    setActivePairFromAnchor(inputB, findPairForAnchor);
    expect(getActiveForm()).toBe(formB);
    expect(getActivePair()).toBe(pairB);
    expect(listener).toHaveBeenLastCalledWith(formB);
  });
});