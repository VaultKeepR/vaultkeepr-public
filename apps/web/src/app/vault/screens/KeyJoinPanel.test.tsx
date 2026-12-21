// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const vaultState = vi.hoisted(() => ({
  createJoinCode: vi.fn()
}));

vi.mock("@vaultkeepr/ui", () => ({
  Button: ({ children, ...props }: Record<string, unknown>) =>
    React.createElement("button", props, children as React.ReactNode)
}));

vi.mock("@/lib/vault-web/useVault", () => ({
  useVault: () => ({
    state: { status: "unlocked" },
    createJoinCode: vaultState.createJoinCode
  })
}));

vi.mock("../i18n", () => ({
  useVaultLocale: () => ({ t: (key: string) => key })
}));

import { KeyJoinPanel } from "./KeyJoinPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  vaultState.createJoinCode.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container?.remove();
  container = null;
});

async function renderPanel(): Promise<void> {
  await act(async () => {
    root!.render(React.createElement(KeyJoinPanel));
  });
}

async function clickGenerate(): Promise<void> {
  await act(async () => {
    (container!.querySelector('[data-testid="key-join-generate"]') as HTMLButtonElement).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("KeyJoinPanel", () => {
  it("shows the generated pairing code", async () => {
    vaultState.createJoinCode.mockResolvedValueOnce({ ok: true, code: "ABCDE-ABCDE-ABCDE-ABCDE" });
    await renderPanel();
    await clickGenerate();
    expect(container!.querySelector('[data-testid="key-join-code"]')?.textContent).toBe(
      "ABCDE-ABCDE-ABCDE-ABCDE"
    );
    expect(container!.querySelector('[data-testid="key-join-error"]')).toBeNull();
  });

  it.each([
    ["locked", "keyJoinLocked"],
    ["no_account_key", "keyJoinNoAccountKey"],
    ["sync_failed", "keyJoinSyncFailed"],
    ["payload_unverified", "keyJoinPayloadUnverified"],
    ["key_invalid", "keyJoinKeyInvalid"],
    ["key_too_large", "keyJoinKeyTooLarge"],
    ["rate_limited", "keyJoinRateLimited"],
    ["unavailable", "keyJoinServiceUnavailable"],
    ["request_rejected", "keyJoinRequestRejected"],
    ["network", "keyJoinNetwork"],
    ["failed", "keyJoinCreateFailed"]
  ])("maps %s to its own message", async (reason, messageKey) => {
    vaultState.createJoinCode.mockResolvedValueOnce({ ok: false, reason });
    await renderPanel();
    await clickGenerate();
    expect(container!.querySelector('[data-testid="key-join-error"]')?.textContent).toBe(messageKey);
  });

  it("keeps unexpected exceptions on the generic message", async () => {
    vaultState.createJoinCode.mockRejectedValueOnce(new Error("synthetic-unexpected"));
    await renderPanel();
    await clickGenerate();
    expect(container!.querySelector('[data-testid="key-join-error"]')?.textContent).toBe("keyJoinCreateFailed");
  });
});
