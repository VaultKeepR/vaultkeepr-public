import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";

vi.mock("./overlays-v2/shims/legacy", () => ({
  showTotpOverlay: vi.fn(),
  showNoTotpHint: vi.fn(),
}));

import { showTotpOverlay, showNoTotpHint } from "./overlays-v2/shims/legacy";
import { requestTotpForFocusedField } from "./totp-fill-handler";

function useEntries(entries: unknown[]) {
  globalThis.chrome = {
    runtime: {
      id: "test-extension-id",
      sendMessage: vi.fn((_msg, cb) => cb({ entries, remaining: 25, period: 30 })),
    },
  } as any;
}

// Champ de code déjà focalisé, comme un autofocus au chargement de la page.
function autofocusedOtp(): HTMLInputElement {
  const input = makeInput({});
  input.type = "text";
  input.name = "app_otp";
  input.id = "app_totp";
  input.setAttribute("autocomplete", "one-time-code");
  input.setAttribute("inputmode", "numeric");
  input.maxLength = 6;
  document.body.appendChild(input);
  input.focus();
  return input;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("requestTotpForFocusedField : champ de code en autofocus", () => {
  beforeEach(() => {
    setupDOM();
    vi.mocked(showTotpOverlay).mockClear();
    vi.mocked(showNoTotpHint).mockClear();
  });

  it("ouvre l'overlay TOTP quand le champ de code est déjà focalisé", async () => {
    useEntries([{ id: "e1", label: "0xJust1", code: "987654" }]);
    autofocusedOtp();
    requestTotpForFocusedField();
    await flush();
    expect(showTotpOverlay).toHaveBeenCalledTimes(1);
  });

  it("n'affiche aucun indice au chargement quand il n'y a pas de code pour ce site", async () => {
    useEntries([]);
    autofocusedOtp();
    requestTotpForFocusedField();
    await flush();
    expect(showNoTotpHint).not.toHaveBeenCalled();
    expect(showTotpOverlay).not.toHaveBeenCalled();
  });

  it("ne fait rien si le champ focalisé n'est pas un champ de code", async () => {
    useEntries([{ id: "e1", label: "0xJust1", code: "987654" }]);
    const email = makeInput({});
    email.type = "email";
    email.name = "email";
    document.body.appendChild(email);
    email.focus();
    requestTotpForFocusedField();
    await flush();
    expect(showTotpOverlay).not.toHaveBeenCalled();
  });

  it("une seule demande par champ, même si la détection est relancée", async () => {
    useEntries([{ id: "e1", label: "0xJust1", code: "987654" }]);
    autofocusedOtp();
    requestTotpForFocusedField();
    requestTotpForFocusedField();
    await flush();
    expect(showTotpOverlay).toHaveBeenCalledTimes(1);
  });
});
