











import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setActiveAnchor } from "../../core/useAnchor";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

import { GeneratePasswordOverlay } from "./index";
import { clearGeneratedPassword, isGeneratedPassword } from "../../../generated-password";

describe("GeneratePasswordOverlay", () => {
  let anchor: HTMLInputElement;

  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();


    anchor = document.createElement("input");
    anchor.type = "password";
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
  });

  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    anchor.remove();
    vi.useRealTimers();
  });

  it("renders nothing when the generate overlay is closed", () => {
    render(<GeneratePasswordOverlay />);
    expect(document.querySelector("[data-vk-generate]")).toBeNull();
  });

  it("renders the generator dialog when opened", () => {
    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const dialog = document.querySelector("[data-vk-generate]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Password generator");
  });

  it("renders the translated strength label (not the raw key) for the current strength", () => {
    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });


    const strengthEl = document.querySelector("[data-vk-generate-strength]");
    expect(strengthEl).not.toBeNull();
    expect(strengthEl?.textContent).toBe("Strong");
    expect(strengthEl?.textContent).not.toContain("contentScript");
  });

  it("renders the translated Copy label (not the raw key)", () => {
    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const copyBtn = document.querySelector("[data-vk-generate-copy]") as HTMLElement;
    expect(copyBtn).not.toBeNull();



    expect(copyBtn.textContent).toContain("Copy");
    expect(copyBtn.textContent).not.toContain("contentScript");
  });



  it("fills both password fields on a signup form (password + confirm)", () => {


    const form = document.createElement("form");
    document.body.appendChild(form);
    const pw = document.createElement("input");
    pw.type = "password";
    pw.name = "password";
    form.appendChild(pw);
    const confirm = document.createElement("input");
    confirm.type = "password";
    confirm.name = "password_confirm";
    form.appendChild(confirm);



    form.appendChild(anchor);

    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const fillBtn = document.querySelector(
      "[data-vk-generate-fill]"
    ) as HTMLButtonElement;
    expect(fillBtn).not.toBeNull();
    expect(fillBtn.disabled).toBe(false);

    act(() => {
      fillBtn.click();
    });

    expect(anchor.value).not.toBe("");


    expect(confirm.value).toBe(anchor.value);
  });



  it("skips the current-password field on a change-password form", () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    const current = document.createElement("input");
    current.type = "password";
    current.autocomplete = "current-password";
    form.appendChild(current);
    const next = document.createElement("input");
    next.type = "password";
    next.autocomplete = "new-password";
    form.appendChild(next);
    const confirm = document.createElement("input");
    confirm.type = "password";
    confirm.name = "password_confirm";
    form.appendChild(confirm);


    form.appendChild(anchor);
    anchor.removeAttribute("autocomplete");
    anchor.setAttribute("autocomplete", "new-password");

    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const fillBtn = document.querySelector(
      "[data-vk-generate-fill]"
    ) as HTMLButtonElement;
    act(() => {
      fillBtn.click();
    });


    expect(anchor.value).not.toBe("");

    expect(confirm.value).toBe(anchor.value);


    expect(current.value).toBe("");
  });

  it("fills a single password field on a login form", () => {

    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const fillBtn = document.querySelector(
      "[data-vk-generate-fill]"
    ) as HTMLButtonElement;
    act(() => {
      fillBtn.click();
    });
    expect(anchor.value).not.toBe("");
  });

  it("remembers the generated password for this page so a submit can offer to save it", () => {
    clearGeneratedPassword();
    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const fillBtn = document.querySelector(
      "[data-vk-generate-fill]"
    ) as HTMLButtonElement;
    act(() => {
      fillBtn.click();
    });
    const input = anchor as HTMLInputElement;
    expect(input.value).not.toBe("");
    expect(isGeneratedPassword(input.value, window.location.href)).toBe(true);
    clearGeneratedPassword();
  });

  it("does not fill password fields from a different (sibling) form", () => {

    const signupForm = document.createElement("form");
    document.body.appendChild(signupForm);
    const pw = document.createElement("input");
    pw.type = "password";
    pw.name = "password";
    signupForm.appendChild(pw);
    const confirm = document.createElement("input");
    confirm.type = "password";
    confirm.name = "password_confirm";
    signupForm.appendChild(confirm);
    signupForm.appendChild(anchor);



    const forgotForm = document.createElement("form");
    document.body.appendChild(forgotForm);
    const forgotEmail = document.createElement("input");
    forgotEmail.type = "email";
    forgotEmail.name = "email";
    forgotForm.appendChild(forgotEmail);

    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor, mode: "anchored" }
      });
    });
    const fillBtn = document.querySelector(
      "[data-vk-generate-fill]"
    ) as HTMLButtonElement;
    act(() => {
      fillBtn.click();
    });

    expect(anchor.value).not.toBe("");
    expect(confirm.value).toBe(anchor.value);





    expect(forgotEmail.value).toBe("");
  });

  it("disables the Fill button in centered mode (no anchor)", () => {
    setActiveAnchor(null);
    render(<GeneratePasswordOverlay />);
    act(() => {
      overlayManager.open("generate", {
        props: { anchor: null, mode: "centered" }
      });
    });
    const fillBtn = document.querySelector(
      "[data-vk-generate-fill]"
    ) as HTMLButtonElement;
    expect(fillBtn).not.toBeNull();
    expect(fillBtn.disabled).toBe(true);
  });
  describe("password fields without a <form> element (signup block)", () => {
    function passwordInput(value = ""): HTMLInputElement {
      const el = document.createElement("input");
      el.type = "password";
      el.value = value;
      return el;
    }
    function generateAndFill(field: HTMLInputElement) {
      render(<GeneratePasswordOverlay />);
      act(() => {
        overlayManager.open("generate", { props: { anchor: field, mode: "anchored" } });
      });
      const fillBtn = document.querySelector("[data-vk-generate-fill]") as HTMLButtonElement;
      act(() => {
        fillBtn.click();
      });
    }

    it("fills the confirmation field of a signup block with no <form>", () => {
      const pw = anchor as HTMLInputElement;
      const block = document.createElement("div");
      document.body.appendChild(block);
      block.appendChild(pw);
      const confirm = passwordInput();
      block.appendChild(confirm);
      generateAndFill(pw);
      expect(pw.value).not.toBe("");
      expect(confirm.value).toBe(pw.value);
    });

    it("leaves a login password outside the signup block alone", () => {
      const pw = anchor as HTMLInputElement;
      const login = document.createElement("div");
      const loginPw = passwordInput("login-password");
      login.appendChild(loginPw);
      document.body.appendChild(login);
      const signup = document.createElement("div");
      document.body.appendChild(signup);
      signup.appendChild(pw);
      const confirm = passwordInput();
      signup.appendChild(confirm);
      generateAndFill(pw);
      expect(confirm.value).toBe(pw.value);
      expect(loginPw.value).toBe("login-password");
    });

    it("does not guess when a block holds more than two password fields", () => {
      const pw = anchor as HTMLInputElement;
      const block = document.createElement("div");
      document.body.appendChild(block);
      block.appendChild(pw);
      const other1 = passwordInput("keep-1");
      const other2 = passwordInput("keep-2");
      block.appendChild(other1);
      block.appendChild(other2);
      generateAndFill(pw);
      expect(pw.value).not.toBe("");
      expect(other1.value).toBe("keep-1");
      expect(other2.value).toBe("keep-2");
    });

    it("skips the current password on a change-password block with no <form>", () => {
      const pw = anchor as HTMLInputElement;
      const block = document.createElement("div");
      document.body.appendChild(block);
      const current = passwordInput("old-password");
      current.setAttribute("autocomplete", "current-password");
      block.appendChild(current);
      block.appendChild(pw);
      const confirm = passwordInput();
      block.appendChild(confirm);
      generateAndFill(pw);
      expect(current.value).toBe("old-password");
      expect(pw.value).not.toBe("");
      expect(confirm.value).toBe(pw.value);
    });
  });
});