














import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM } from "../../test-helper";
import {
  createPerFormMutationObserver,
  PER_FORM_DEBOUNCE_MS,
  type PerFormMutationManager,
  type PerFormMutationCallbacks } from
"./per-form-mutation-observer";

function makeInput(attrs: Record<string, string>): HTMLInputElement {
  const inp = document.createElement("input");
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "type") inp.type = v;else
    inp.setAttribute(k, v);
  }

  Object.defineProperty(inp, "offsetWidth", { configurable: true, value: 100 });
  Object.defineProperty(inp, "offsetHeight", { configurable: true, value: 20 });
  return inp;
}

function makeForm(...inputs: HTMLInputElement[]): HTMLFormElement {
  const form = document.createElement("form");
  for (const inp of inputs) form.appendChild(inp);
  document.body.appendChild(form);
  return form;
}







function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => {



    queueMicrotask(() => queueMicrotask(resolve));
  });
}

describe("createPerFormMutationObserver (Fix #11)", () => {
  let callbacks: PerFormMutationCallbacks;
  let manager: PerFormMutationManager;

  beforeEach(() => {
    setupDOM();
    callbacks = {
      onFormAdded: vi.fn(),
      onFormRemoved: vi.fn(),
      onFormMutation: vi.fn()
    };
    manager = createPerFormMutationObserver(callbacks, { debounceMs: 50 });
  });

  afterEach(() => {
    manager.stop();
  });



  it("starts in stopped state", () => {
    expect(manager.isRunning()).toBe(false);
    expect(manager.observedFormCount()).toBe(0);
  });

  it("becomes running after start()", () => {
    manager.start();
    expect(manager.isRunning()).toBe(true);
  });

  it("catches up on existing forms at start()", async () => {
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    manager.start();
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(1);
    expect(callbacks.onFormAdded).toHaveBeenCalledWith(form);
  });

  it("ignores forms with no login-relevant inputs at start()", async () => {
    makeForm(makeInput({ type: "checkbox" }), makeInput({ type: "submit" }));
    manager.start();
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(0);
  });

  it("is idempotent: start() called twice is a no-op", () => {
    manager.start();
    manager.start();
    expect(manager.observedFormCount()).toBe(0);
  });



  it("reacts to a form added dynamically", async () => {
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(1);
    expect(callbacks.onFormAdded).toHaveBeenCalledWith(form);
  });

  it("ignores forms with no login-relevant inputs added dynamically", async () => {
    manager.start();
    await flushMicrotasks();
    makeForm(makeInput({ type: "checkbox" }));
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(0);
    expect(callbacks.onFormAdded).not.toHaveBeenCalled();
  });

  it("reacts to a form nested in a div", async () => {
    manager.start();
    await flushMicrotasks();
    const div = document.createElement("div");
    document.body.appendChild(div);
    const form = document.createElement("form");
    form.appendChild(makeInput({ type: "email" }));
    form.appendChild(makeInput({ type: "password" }));
    div.appendChild(form);
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(1);
    expect(callbacks.onFormAdded).toHaveBeenCalledWith(form);
  });



  it("disconnects the per-form observer when the form is removed", async () => {
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(1);
    form.remove();
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(0);
    expect(callbacks.onFormRemoved).toHaveBeenCalledWith(form);
  });

  it("does not fire onFormMutation after the form is removed", async () => {
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();
    form.remove();
    await flushMicrotasks();

    const newInput = makeInput({ type: "text" });
    form.appendChild(newInput);
    await flushMicrotasks();
    expect(callbacks.onFormMutation).not.toHaveBeenCalled();
  });



  it("fires onFormMutation when an input is added to a form", async () => {
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();
    const newInput = makeInput({ type: "text", name: "captcha" });
    form.appendChild(newInput);
    await flushMicrotasks();


    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));
    expect(callbacks.onFormMutation).toHaveBeenCalledWith(form);
  });

  it("fires onFormMutation when a watched attribute changes on an input", async () => {
    manager.start();
    await flushMicrotasks();
    const emailInput = makeInput({ type: "email" });
    const form = makeForm(emailInput, makeInput({ type: "password" }));
    await flushMicrotasks();
    emailInput.setAttribute("name", "username");
    await flushMicrotasks();
    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));
    expect(callbacks.onFormMutation).toHaveBeenCalledWith(form);
  });

  it("does NOT fire onFormMutation for unwatched attribute changes (class, style)", async () => {
    manager.start();
    await flushMicrotasks();
    const emailInput = makeInput({ type: "email" });
    makeForm(emailInput, makeInput({ type: "password" }));
    await flushMicrotasks();
    emailInput.setAttribute("class", "foo");
    emailInput.setAttribute("style", "color: red");
    await flushMicrotasks();
    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));
    expect(callbacks.onFormMutation).not.toHaveBeenCalled();
  });

  it("throttles the mutation callback per-form (multiple mutations = 1 call)", async () => {
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();

    for (let i = 0; i < 5; i++) {
      const inp = makeInput({ type: "text" });
      form.appendChild(inp);
    }
    await flushMicrotasks();
    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));

    expect(callbacks.onFormMutation).toHaveBeenCalledTimes(1);
  });

  it("throttles independently per-form (form A's mutations don't delay form B)", async () => {
    manager.start();
    await flushMicrotasks();
    const formA = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    const formB = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();

    formA.appendChild(makeInput({ type: "text" }));
    await flushMicrotasks();

    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));

    expect(callbacks.onFormMutation).toHaveBeenCalledWith(formA);

    formB.appendChild(makeInput({ type: "text" }));
    await flushMicrotasks();
    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));
    expect(callbacks.onFormMutation).toHaveBeenCalledWith(formB);
  });



  it("stop() disconnects all observers", async () => {
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();
    expect(manager.observedFormCount()).toBe(1);
    manager.stop();
    expect(manager.isRunning()).toBe(false);
    expect(manager.observedFormCount()).toBe(0);

    form.remove();
    makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();

    expect(callbacks.onFormAdded).toHaveBeenCalledTimes(1);
  });

  it("stop() is idempotent", () => {
    manager.start();
    manager.stop();
    manager.stop();
    expect(manager.isRunning()).toBe(false);
  });



  it("does not crash if onFormAdded throws", async () => {
    callbacks.onFormAdded = vi.fn(() => {
      throw new Error("boom");
    });
    manager.start();
    await flushMicrotasks();
    expect(() => {
      makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    }).not.toThrow();
    await flushMicrotasks();
  });

  it("does not crash if onFormMutation throws", async () => {
    callbacks.onFormMutation = vi.fn(() => {
      throw new Error("boom");
    });
    manager.start();
    await flushMicrotasks();
    const form = makeForm(makeInput({ type: "email" }), makeInput({ type: "password" }));
    await flushMicrotasks();
    form.appendChild(makeInput({ type: "text" }));
    await flushMicrotasks();
    await new Promise((r) => setTimeout(r, PER_FORM_DEBOUNCE_MS + 20));

    expect(callbacks.onFormMutation).toHaveBeenCalled();
  });
});