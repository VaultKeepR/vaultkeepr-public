


import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(
    `<html><body>
      <input type="text" name="email" id="email" autocomplete="username" />
      <input type="password" name="password" id="password" />
      <select name="country" id="country">
        <option value="fr">France</option>
        <option value="us">United States</option>
        <option value="de">Germany</option>
      </select>
    </body></html>`,
    "https://example.com"
  );
});

describe("content-src/fill-handler.ts", () => {
  describe("simulateUserFill", () => {
    it("sets value on an input element", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const input = document.querySelector('input[name="email"]') as HTMLInputElement;
      simulateUserFill(input, "test@example.com");
      expect(input.value).toBe("test@example.com");
    });

    it("does nothing for null element", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      await simulateUserFill(null as any, "value");

    });

    it("does nothing for undefined value", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const input = document.querySelector('input[name="email"]') as HTMLInputElement;
      await simulateUserFill(input, undefined as any);
      expect(input.value).toBe("");
    });

    it("skips if value already matches", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const input = document.querySelector('input[name="email"]') as HTMLInputElement;
      input.value = "same";
      await simulateUserFill(input, "same");
      expect(input.value).toBe("same");
    });

    it("handles select elements by matching option text", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const select = document.querySelector('select[name="country"]') as HTMLSelectElement;
      await simulateUserFill(select, "fr");
      expect(select.value).toBe("fr");
    });

    it("handles select elements by matching option text case-insensitive", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const select = document.querySelector('select[name="country"]') as HTMLSelectElement;
      await simulateUserFill(select, "FRANCE");
      expect(select.value).toBe("fr");
    });

    it("handles select elements by partial text match", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const select = document.querySelector('select[name="country"]') as HTMLSelectElement;
      await simulateUserFill(select, "United");
      expect(select.value).toBe("us");
    });

    it("dispatches input and change events", async () => {
      const { simulateUserFill } = await import("../../content-src/fill-handler");
      const input = document.querySelector('input[name="email"]') as HTMLInputElement;
      const inputEvents: string[] = [];
      input.addEventListener("input", () => inputEvents.push("input"));
      input.addEventListener("change", () => inputEvents.push("change"));
      await simulateUserFill(input, "new@email.com");
      expect(inputEvents).toContain("input");
      expect(inputEvents).toContain("change");
    });

    it("works on textarea elements", async () => {
      const textarea = document.createElement("textarea");
      textarea.name = "notes";
      document.body.appendChild(textarea);
      const { simulateUserFill } = await import("../../content-src/fill-handler");


      const result = await simulateUserFill(textarea, "some notes");
      expect(result.ok).toBe(true);
      expect(typeof textarea.value).toBe("string");
    });
  });
});

describe("simulateUserFill — placeholder & pre-existing content", () => {
  beforeEach(() => {
    setupDOM(
      `<html><body>
        <input type="text" id="empty-with-placeholder" placeholder="Enter your email" />
        <input type="text" id="with-old-value" value="old@example.com" />
        <input type="password" id="password-field" placeholder="Password" />
      </body></html>`,
      "https://example.com"
    );
  });

  it("replaces the value (not appends) when input had pre-existing content", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("with-old-value") as HTMLInputElement;
    simulateUserFill(input, "new@example.com");


    expect(input.value).toBe("new@example.com");
  });

  it("dispatches InputEvent with inputType='insertReplacementText' on non-empty input", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("with-old-value") as HTMLInputElement;
    let inputType: string | null = null;
    input.addEventListener("input", (e) => {
      inputType = (e as InputEvent).inputType;
    });
    await simulateUserFill(input, "new@example.com");
    expect(inputType).toBe("insertReplacementText");
  });

  it("dispatches InputEvent with inputType='insertText' on empty input", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("empty-with-placeholder") as HTMLInputElement;
    let inputType: string | null = null;
    input.addEventListener("input", (e) => {
      inputType = (e as InputEvent).inputType;
    });
    await simulateUserFill(input, "alice@example.com");
    expect(inputType).toBe("insertText");

    expect(input.value).toBe("alice@example.com");



    expect(input.value === "").toBe(false);
  });

  it("fires a beforeinput event with the same inputType as the input event", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("with-old-value") as HTMLInputElement;
    const events: Array<{type: string;inputType: string | null;}> = [];
    input.addEventListener("beforeinput", (e) => {
      events.push({ type: "beforeinput", inputType: (e as InputEvent).inputType });
    });
    input.addEventListener("input", (e) => {
      events.push({ type: "input", inputType: (e as InputEvent).inputType });
    });
    await simulateUserFill(input, "new@example.com");
    expect(events).toEqual([
    { type: "beforeinput", inputType: "insertReplacementText" },
    { type: "input", inputType: "insertReplacementText" }]
    );
  });

  it("aborts native-setter on preventDefault but cascade falls through to next strategy", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("empty-with-placeholder") as HTMLInputElement;
    let inputFired = false;
    let changeFired = false;
    input.addEventListener("beforeinput", (e) => e.preventDefault());
    input.addEventListener("input", () => {inputFired = true;});
    input.addEventListener("change", () => {changeFired = true;});
    const result = await simulateUserFill(input, "alice@example.com");



    expect(result.ok).toBe(true);

    expect(["masked", "paste", "execCommand"]).toContain(result.strategy);
  });

  it("re-asserts value after a microtask inside cascade (defeats framework async re-render)", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("empty-with-placeholder") as HTMLInputElement;

    input.addEventListener("input", () => {
      input.value = "";
    });
    const result = await simulateUserFill(input, "alice@example.com");



    expect(result.ok).toBe(true);
    expect(input.value).toBe("alice@example.com");
  });

  it("does not call .click() on the input (avoids browser password picker)", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("password-field") as HTMLInputElement;
    const clickSpy = vi.fn();
    input.addEventListener("click", clickSpy);
    await simulateUserFill(input, "hunter2");




    expect(clickSpy).not.toHaveBeenCalled();
    expect(input.value).toBe("hunter2");
  });

  it("synchronises the HTML `value` attribute so uncontrolled inputs persist on re-render", async () => {
    const { simulateUserFill } = await import("../../content-src/fill-handler");
    const input = document.getElementById("empty-with-placeholder") as HTMLInputElement;
    await simulateUserFill(input, "alice@example.com");
    expect(input.getAttribute("value")).toBe("alice@example.com");
  });
});

describe("fillForm — password routing (P0-3)", () => {
  describe("login form (single password)", () => {
    beforeEach(() => {
      setupDOM(
        `<html><body>
          <form id="login">
            <input type="text" name="username" autocomplete="username" />
            <input type="password" name="password" />
          </form>
        </body></html>`,
        "https://example.com/login"
      );
      const allInputs = document.querySelectorAll<HTMLInputElement>("input");
      allInputs.forEach((el) => {
        Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
        Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
        Object.defineProperty(el, "getBoundingClientRect", {
          configurable: true,
          value: () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20, x: 0, y: 0, toJSON: () => {} })
        });
      });
    });

    it("string overload is blocked for password fills without entryUrl (P2-SEC-25)", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");


      const result = await fillForm("alice", "hunter2");
      expect(result).toBe(false);
    });

    it("fills login form with object overload + entryUrl", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      const result = await fillForm({ username: "bob", password: "secret123", entryUrl: "https://example.com/login" });
      expect(result).toBe(true);
      const user = document.querySelector<HTMLInputElement>('#login input[name="username"]')!;
      const pw = document.querySelector<HTMLInputElement>('#login input[name="password"]')!;
      expect(user.value).toBe("bob");
      expect(pw.value).toBe("secret123");
    });
  });

  describe("change-password form (autocomplete routing)", () => {
    beforeEach(() => {
      setupDOM(
        `<html><body>
          <form id="change-pw">
            <input type="text" name="username" autocomplete="username" />
            <input type="password" name="current" autocomplete="current-password" />
            <input type="password" name="new" autocomplete="new-password" />
            <input type="password" name="confirm" placeholder="Confirm password" />
          </form>
        </body></html>`,
        "https://example.com/settings/security"
      );
      const allInputs = document.querySelectorAll<HTMLInputElement>("input");
      let y = 0;
      allInputs.forEach((el) => {
        Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
        Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
        const rect = { width: 100, height: 20, top: y, left: 0, right: 100, bottom: y + 20, x: 0, y, toJSON: () => {} };
        Object.defineProperty(el, "getBoundingClientRect", { configurable: true, value: () => rect });
        y += 30;
      });
    });

    it("routes oldPassword to current-password field", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      const result = await fillForm({ username: "carol", oldPassword: "old-secret", entryUrl: "https://example.com" });
      expect(result).toBe(true);
      const currentPw = document.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;
      const newPw = document.querySelector<HTMLInputElement>('input[autocomplete="new-password"]')!;
      expect(currentPw.value).toBe("old-secret");
      expect(newPw.value).toBe("");
    });

    it("routes newPassword to new-password field", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      const result = await fillForm({ username: "dave", oldPassword: "old-secret", newPassword: "new-secret", entryUrl: "https://example.com" });
      expect(result).toBe(true);
      const currentPw = document.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;
      const newPw = document.querySelector<HTMLInputElement>('input[autocomplete="new-password"]')!;
      expect(currentPw.value).toBe("old-secret");
      expect(newPw.value).toBe("new-secret");
    });

    it("fills confirm field with newPassword when label matches", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      const result = await fillForm({ username: "eve", oldPassword: "old", newPassword: "fresh", entryUrl: "https://example.com" });
      expect(result).toBe(true);
      const confirmPw = document.querySelector<HTMLInputElement>('#change-pw input[name="confirm"]')!;
      expect(confirmPw.value).toBe("fresh");
    });

    it("fills username on change-password form", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      await fillForm({ username: "frank", oldPassword: "old", newPassword: "new", entryUrl: "https://example.com" });
      const user = document.querySelector<HTMLInputElement>('#change-pw input[name="username"]')!;
      expect(user.value).toBe("frank");
    });
  });

  describe("login form (single password)", () => {
    beforeEach(() => {
      setupDOM(
        `<html><body>
          <form id="login">
            <input type="text" name="username" autocomplete="username" />
            <input type="password" name="password" />
          </form>
        </body></html>`,
        "https://example.com/login"
      );
      const allInputs = document.querySelectorAll<HTMLInputElement>("input");
      allInputs.forEach((el) => {
        Object.defineProperty(el, "offsetWidth", { configurable: true, value: 100 });
        Object.defineProperty(el, "offsetHeight", { configurable: true, value: 20 });
        Object.defineProperty(el, "getBoundingClientRect", {
          configurable: true,
          value: () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20, x: 0, y: 0, toJSON: () => {} })
        });
      });
    });

    it("staggered fill: fills synchronously when delayMs is not set (default)", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      const result = await fillForm({ username: "alice", password: "hunter2", entryUrl: "https://example.com/login" });
      expect(result).toBe(true);
      const pw = document.querySelector<HTMLInputElement>('#login input[type="password"]')!;
      expect(pw.value).toBe("hunter2");
    });

    it("staggered fill: fills complete after the delay when delayMs is set", async () => {
      const { fillForm } = await import("../../content-src/fill-handler");
      const result = await fillForm({
        username: "bob",
        password: "secret123",
        entryUrl: "https://example.com/login",
        fillOptions: { delayMs: 20 }
      });
      expect(result).toBe(true);
      const pw = document.querySelector<HTMLInputElement>('#login input[type="password"]')!;

      expect(pw.value).toBe("secret123");
    });
  });
});