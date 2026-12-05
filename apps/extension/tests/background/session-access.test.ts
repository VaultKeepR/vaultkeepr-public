import { describe, it, expect, vi, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

// C24 : chrome.storage.session contient les entrées déchiffrées. Il ne doit jamais
// être ouvert aux contextes non fiables (content scripts), donc aucun
// setAccessLevel(TRUSTED_AND_UNTRUSTED_CONTEXTS) au chargement du background.
describe("chrome.storage.session access (C24)", () => {
  let mock: MockChrome;

  beforeEach(() => {
    mock = installChromeMock();
    resetChromeMock(mock);
  });

  it("does not open session storage to untrusted contexts on load", async () => {
    const setAccessLevel = vi.fn();
    (mock.storage.session as unknown as { setAccessLevel: typeof setAccessLevel }).setAccessLevel =
      setAccessLevel;

    vi.resetModules();
    await import("../../background-src/messaging.js");

    const widened = setAccessLevel.mock.calls.some(
      ([arg]) => (arg as { accessLevel?: string } | undefined)?.accessLevel === "TRUSTED_AND_UNTRUSTED_CONTEXTS"
    );
    expect(widened).toBe(false);
  });
});
