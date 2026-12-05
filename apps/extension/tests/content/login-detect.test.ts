import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
import { installChromeMock } from "../helpers/chrome-mock";
import { makeInput } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com/login");
  installChromeMock();
  vi.resetModules();
});

async function buildForm(fields: Array<Record<string, string>>, opts?: { buttonText?: string; heading?: string }): Promise<HTMLFormElement> {
  const { detectFormIntent } = await import("../../content-src/login-detect");
  const form = document.createElement("form");
  document.body.appendChild(form);
  if (opts?.heading) {
    const h = document.createElement("h1");
    h.textContent = opts.heading;
    form.appendChild(h);
  }
  for (const attrs of fields) {
    const input = makeInput(attrs);
    form.appendChild(input);
  }
  if (opts?.buttonText) {
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = opts.buttonText;
    form.appendChild(btn);
  }
  return form;
}

describe("detectFormIntent — false-positive regressions", () => {
  it("French login page with a 'nom d'utilisateur' field stays login (bare nom no longer flips to signup)", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { name: "user", placeholder: "Nom d'utilisateur", type: "text" },
        { type: "password" }
      ],
      { buttonText: "Se connecter" }
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("login");
  });

  it("French signup with prenom field still detected as signup", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { placeholder: "Prénom", type: "text" },
        { type: "password" },
        { placeholder: "Confirmer", type: "password" }
      ],
      { buttonText: "Créer un compte" }
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("signup");
  });

  it("KYC/document expiry-date field does not flip to checkout", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { id: "doc_expiry_date", placeholder: "Date d'expiration du document", type: "text" },
        { type: "password" }
      ]
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).not.toBe("checkout");
  });

  it("real card fields still flip to checkout", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { name: "cc-number", type: "text" },
        { type: "password" }
      ]
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("checkout");
  });

  it("nom de famille still flips to signup", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { placeholder: "Nom de famille", type: "text" },
        { type: "password" }
      ],
      { buttonText: "S'inscrire" }
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("signup");
  });

  it("signup page whose form contains a 'Log in' link still reads signup (pw-anchored context)", async () => {
    // Gandi-style: signup form with autocomplete=new-password + a Log in link
    // inside the same scope — the form-centered context used to outvote it.
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { name: "new_account.email", type: "email", autocomplete: "email" },
        { name: "new_account.firstname", type: "text", autocomplete: "given-name" },
        { name: "new_account.lastname", type: "text", autocomplete: "family-name" },
        { name: "new_account.password", type: "password", autocomplete: "new-password" }
      ],
      { buttonText: "Create account" }
    );
    const link = document.createElement("a");
    link.textContent = "Log in";
    link.href = "/login";
    form.appendChild(link);
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("signup");
  });

  it("strong signup submit verb outvotes an OAuth-flavored login call (Zoho)", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { type: "text", placeholder: "Email or phone" },
        { type: "password" },
        { type: "button", value: "Google" },
        { type: "button", value: "Facebook" }
      ],
      { buttonText: "S'inscrire maintenant" }
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("signup");
  });

  it("GitHub 'Go to file' combobox on a repo page never becomes a login field", async () => {
    const { detectFormIntent, isLikelySearchOrFilterInput } = await import("../../content-src/login-detect");
    const input = makeInput({
      type: "text",
      name: "q",
      autocomplete: "off",
      placeholder: "Go to file",
      "aria-label": "Go to file"
    }) as HTMLInputElement;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    expect(isLikelySearchOrFilterInput(input)).toBe(true);
    // page has no credential form at all -> unknown
    document.body.appendChild(input);
    expect(detectFormIntent(document.body as unknown as HTMLElement)).toBe("unknown");
  });

  it("Proton /login: bare new-password on a login page stays login (anti-PM trick)", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { type: "email", autocomplete: "username" },
        { type: "password", autocomplete: "new-password" }
      ]
    ); // NO submit button text, NO identity fields
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("login");
  });

  it("signup with identity fields + signup verb stays signup even on /login page", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    const form = await buildForm(
      [
        { name: "new_account.email", type: "email", autocomplete: "email" },
        { name: "new_account.firstname", type: "text", autocomplete: "given-name" },
        { name: "new_account.password", type: "password", autocomplete: "new-password" }
      ],
      { buttonText: "Create account" }
    );
    expect(detectFormIntent(form as unknown as HTMLElement)).toBe("signup");
  });

  it("formless bare text field is not a multi-step username (needs autocomplete)", async () => {
    const { detectFormIntent } = await import("../../content-src/login-detect");
    // standalone field outside any form: only autocomplete=username qualifies
    const bare = makeInput({ type: "text", name: "q", placeholder: "Search" }) as HTMLInputElement;
    const pw = makeInput({ type: "password" }) as HTMLInputElement;
    pw.style.display = "none";
    document.body.appendChild(bare);
    document.body.appendChild(pw);
    const { enumerateLoginPairs } = await import("../../content-src/login-detect");
    const pairs = enumerateLoginPairs();
    expect(pairs.some((p) => p.usernameInput === bare)).toBe(false);
  });
});
