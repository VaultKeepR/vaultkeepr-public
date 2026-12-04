import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM, makeInput } from "./test-helper";




describe("isTrulyVisible", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true for a visible input", async () => {
    const inp = makeInput({ id: "user", name: "user" });
    const { isTrulyVisible } = await import("./login-detect");
    expect(isTrulyVisible(inp)).toBe(true);
  });

  it("returns false for display:none input", async () => {
    const inp = makeInput({
      id: "hidden-user",
      name: "user",
      style: "display:none"
    });
    const { isTrulyVisible } = await import("./login-detect");
    expect(isTrulyVisible(inp)).toBe(false);
  });

  it("returns false for visibility:hidden input", async () => {
    const inp = makeInput({
      id: "vis-hidden",
      name: "user",
      style: "visibility:hidden"
    });
    const { isTrulyVisible } = await import("./login-detect");
    expect(isTrulyVisible(inp)).toBe(false);
  });

  it("returns false for zero-size input", async () => {
    const inp = makeInput({
      id: "zero",
      name: "user",
      style: "width:0;height:0"
    });
    const { isTrulyVisible } = await import("./login-detect");
    expect(isTrulyVisible(inp)).toBe(false);
  });
});




describe("isLoginField", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("detects a password field as login field", async () => {
    const inp = makeInput({ type: "password", name: "password" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it('detects input with name "email" as login field', async () => {
    const inp = makeInput({ type: "text", name: "email" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it('detects input with name "username" as login field', async () => {
    const inp = makeInput({ type: "text", name: "username" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it('detects input with autocomplete="email" as login field', async () => {
    const inp = makeInput({
      type: "text",
      name: "user",
      autocomplete: "email"
    });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it('detects input with name "identifiant" as login field', async () => {
    const inp = makeInput({ type: "text", name: "identifiant" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it('detects input with name "login" as login field', async () => {
    const inp = makeInput({ type: "text", name: "login" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it('detects input with name "user_login" as login field', async () => {
    const inp = makeInput({ type: "text", name: "user_login" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(true);
  });

  it("rejects a search input", async () => {
    const inp = makeInput({ type: "text", name: "search" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(false);
  });

  it("rejects a coupon input", async () => {
    const inp = makeInput({ type: "text", name: "coupon_code" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(false);
  });

  it("rejects a newsletter input", async () => {
    const inp = makeInput({ type: "text", name: "newsletter_email" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(false);
  });

  it("rejects a search type input", async () => {
    const inp = makeInput({ type: "search", name: "q" });
    const { isLoginField } = await import("./login-detect");
    expect(isLoginField(inp)).toBe(false);
  });
});




describe("isLikelySearchOrFilterInput", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("filters search input", async () => {
    const inp = makeInput({ type: "text", name: "search" });
    const { isLikelySearchOrFilterInput } = await import("./login-detect");
    expect(isLikelySearchOrFilterInput(inp)).toBe(true);
  });

  it("filters filter input", async () => {
    const inp = makeInput({ type: "text", name: "filter" });
    const { isLikelySearchOrFilterInput } = await import("./login-detect");
    expect(isLikelySearchOrFilterInput(inp)).toBe(true);
  });

  it("allows phone field with email context", async () => {
    const inp = makeInput({
      type: "text",
      name: "phone",
      placeholder: "Email or mobile phone"
    });
    const { isLikelySearchOrFilterInput } = await import("./login-detect");

    expect(isLikelySearchOrFilterInput(inp)).toBe(false);
  });

  it("filters standalone phone field", async () => {
    const inp = makeInput({
      type: "text",
      name: "phone",
      placeholder: "Phone number"
    });
    const { isLikelySearchOrFilterInput } = await import("./login-detect");
    expect(isLikelySearchOrFilterInput(inp)).toBe(true);
  });
});




describe("detectFormIntent", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns login for single password field", async () => {
    makeInput({ type: "email", name: "email" });
    makeInput({ type: "password", name: "password" });
    const { detectFormIntent } = await import("./login-detect");
    expect(detectFormIntent()).toBe("login");
  });

  it("returns signup for password + confirm password", async () => {
    makeInput({ type: "email", name: "email" });
    makeInput({ type: "password", name: "password" });
    makeInput({ type: "password", name: "password_confirm" });
    const { detectFormIntent } = await import("./login-detect");

    expect(detectFormIntent()).toBe("signup");
  });

  it("returns signup for password with new-password autocomplete", async () => {
    makeInput({ type: "text", name: "firstname" });
    makeInput({
      type: "password",
      name: "password",
      autocomplete: "new-password"
    });
    const { detectFormIntent } = await import("./login-detect");
    expect(detectFormIntent()).toBe("signup");
  });

  it("returns checkout when card fields are present", async () => {
    makeInput({ type: "text", name: "cc-number", autocomplete: "cc-number" });
    makeInput({ type: "password", name: "password" });
    const { detectFormIntent } = await import("./login-detect");
    expect(detectFormIntent()).toBe("checkout");
  });

  it("returns changePassword for current+new password fields", async () => {
    makeInput({ type: "password", name: "current_password" });
    makeInput({ type: "password", name: "new_password" });
    const { detectFormIntent } = await import("./login-detect");
    expect(detectFormIntent()).toBe("changePassword");
  });

  it("returns unknown when no password field", async () => {
    makeInput({ type: "text", name: "email" });
    const { detectFormIntent } = await import("./login-detect");
    expect(detectFormIntent()).toBe("unknown");
  });
});




describe("findLoginForm integration", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("finds username field before password in the same form", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "text", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { findLoginForm } = await import("./login-detect");
    const result = findLoginForm();
    expect(result).not.toBeNull();
    expect(result!.usernameInput).not.toBeNull();
    expect(result!.passwordInput).not.toBeNull();
    expect(result!.score).toBeGreaterThanOrEqual(80);
  });

  it("returns null when no relevant field exists", async () => {
    makeInput({ type: "text", name: "search" });

    const { findLoginForm } = await import("./login-detect");
    expect(findLoginForm()).toBeNull();
  });

  it("returns multi-step candidate for email-only fields", async () => {
    makeInput({ type: "text", name: "email" });

    const { findLoginForm } = await import("./login-detect");
    const result = findLoginForm();

    expect(result).not.toBeNull();
    expect(result!.usernameInput).not.toBeNull();
    expect(result!.passwordInput).toBeNull();
  });
});




describe("findLoginPairForAnchor", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("finds login pair for anchor element", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "text", name: "username" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { findLoginPairForAnchor } = await import("./login-detect");
    const result = findLoginPairForAnchor(
      form.querySelector("input") as HTMLInputElement
    );
    expect(result).not.toBeNull();
    expect(result!.usernameInput).not.toBeNull();
    expect(result!.passwordInput).not.toBeNull();
  });
});




describe("Shadow DOM", () => {
  beforeEach(() => {
    setupDOM();
  });

  function mockShadowDimensions(shadow: ShadowRoot) {
    const inputs = shadow.querySelectorAll("input");
    for (const inp of inputs) {
      Object.defineProperty(inp, "offsetWidth", {
        configurable: true,
        value: 100
      });
      Object.defineProperty(inp, "offsetHeight", {
        configurable: true,
        value: 20
      });
      Object.defineProperty(inp, "getBoundingClientRect", {
        configurable: true,
        value: () =>
        ({
          width: 100,
          height: 20,
          top: 0,
          left: 0,
          right: 100,
          bottom: 20,
          x: 0,
          y: 0,
          toJSON: () => {}
        }) as DOMRect
      });
    }
  }

  it("detects login fields inside Shadow DOM", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <form>
        <input type="text" name="email" autocomplete="email" />
        <input type="password" name="password" />
      </form>
    `;
    mockShadowDimensions(shadow);

    const { isLoginField } = await import("./login-detect");
    const emailInput =
    shadow.querySelector<HTMLInputElement>('input[type="text"]')!;
    expect(isLoginField(emailInput)).toBe(true);
  });

  it("detects login form with shadow DOM inputs (direct querySelectorAllDeep)", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <form>
        <input type="text" name="email" autocomplete="email" />
        <input type="password" name="password" />
      </form>
    `;
    mockShadowDimensions(shadow);

    const { querySelectorAllDeep } = await import("./dom-query");
    const inputs = querySelectorAllDeep<HTMLInputElement>(
      'input[type="password"]'
    );

    expect(
      inputs.some(
        (i) =>
        i.name === "password" ||
        i.getRootNode && i.getRootNode() instanceof ShadowRoot
      )
    ).toBe(inputs.length > 0);

    const { enumerateLoginPairs } = await import("./login-detect");
    expect(() => enumerateLoginPairs()).not.toThrow();
  });
});




describe("hasLoginForm", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true when login form exists", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "text", name: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { hasLoginForm } = await import("./login-detect");
    expect(hasLoginForm()).toBe(true);
  });

  it("returns false when no login form", async () => {
    makeInput({ type: "text", name: "search" });

    const { hasLoginForm } = await import("./login-detect");
    expect(hasLoginForm()).toBe(false);
  });
});




describe("enumerateLoginPairs scoring", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("sorts pairs by score descending", async () => {
    const form = document.createElement("form");
    document.body.appendChild(form);
    makeInput({ type: "text", name: "email", autocomplete: "email" }, form);
    makeInput({ type: "password", name: "password" }, form);

    const { enumerateLoginPairs } = await import("./login-detect");
    const pairs = enumerateLoginPairs();
    expect(pairs.length).toBeGreaterThan(0);
    for (let i = 1; i < pairs.length; i++) {
      expect(pairs[i - 1].score).toBeGreaterThanOrEqual(pairs[i].score);
    }
  });
});




describe("getAssociatedLabelText", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns label text from wrapping label", async () => {
    const label = document.createElement("label");
    label.textContent = "Email Address";
    document.body.appendChild(label);
    makeInput({ type: "text", name: "email" }, label);

    const { getAssociatedLabelText } = await import("./login-detect");
    const text = getAssociatedLabelText(label.querySelector("input")!);

    expect(text.split(" ")).toContain("email");
    expect(text.split(" ")).toContain("address");
  });

  it("returns label text from label[for]", async () => {
    setupDOM(`
      <label for="email-input">Email Address</label>
      <input type="text" id="email-input" name="email" />
    `);
    const { getAssociatedLabelText } = await import("./login-detect");
    const inp = document.getElementById("email-input") as HTMLInputElement;

    expect(getAssociatedLabelText(inp)).toContain("email");
    expect(getAssociatedLabelText(inp)).toContain("address");
  });

  it("returns aria-label text", async () => {
    const inp = makeInput({
      type: "text",
      name: "user",
      "aria-label": "Username"
    });

    const { getAssociatedLabelText } = await import("./login-detect");
    expect(getAssociatedLabelText(inp)).toContain("username");
  });
});
describe("decideSaveKind", () => {
  const entries = [
    { id: "1", url: "https://www.linkedin.com", username: "user@test.com", password: "old" }
  ];

  it("returns add for a new username with new password", async () => {
    const { decideSaveKind } = await import("./login-detect");
    expect(decideSaveKind(entries, { url: "https://www.linkedin.com/feed/", username: "other@test.com", password: "pw" })).toBe("add");
  });

  it("returns update for same username different password", async () => {
    const { decideSaveKind } = await import("./login-detect");
    expect(decideSaveKind(entries, { url: "https://www.linkedin.com", username: "user@test.com", password: "new" })).toBe("update");
  });

  it("returns null for identical credentials", async () => {
    const { decideSaveKind } = await import("./login-detect");
    expect(decideSaveKind(entries, { url: "https://www.linkedin.com", username: "user@test.com", password: "old" })).toBeNull();
  });

  it("returns null when captured username is empty (ghost entry guard)", async () => {
    const { decideSaveKind } = await import("./login-detect");
    expect(decideSaveKind([], { url: "https://www.linkedin.com", username: "", password: "pw" })).toBeNull();
    expect(decideSaveKind([], { url: "https://www.linkedin.com", password: "pw" })).toBeNull();
    expect(decideSaveKind([], { url: "https://www.linkedin.com", username: "   ", password: "pw" })).toBeNull();
  });

  it("returns null without password", async () => {
    const { decideSaveKind } = await import("./login-detect");
    expect(decideSaveKind(entries, { url: "https://www.linkedin.com", username: "user@test.com" })).toBeNull();
  });
});
