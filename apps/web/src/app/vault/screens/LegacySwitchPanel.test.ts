// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const EN_NOTICE =
  "The heir link gives access to the vault: only give it to someone you trust. Our server refuses access until the claim is validated, but this is a protection enforced by our server, not a guarantee from encryption: someone who holds the link and obtains the envelope by another channel could decrypt it.";
const FR_NOTICE =
  "Le lien héritier donne accès au coffre : ne le confiez qu'à une personne de confiance. Notre serveur refuse l'accès tant que la réclamation n'est pas validée, mais c'est une protection assurée par notre serveur, pas une garantie de chiffrement : un détenteur du lien qui obtiendrait l'enveloppe par un autre canal pourrait déchiffrer.";

const OWNER = "0x1111111111111111111111111111111111111111";
const CLAIM_ADDRESS = "0x2222222222222222222222222222222222222222";

function installLocalStorage(): void {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  if (typeof window !== "undefined") {
    Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
  }
}

installLocalStorage();

const state = vi.hoisted(() => ({
  active: false,
  blockNumber: 1,
  toasts: [] as string[],
  vault: {
    state: {
      status: "unlocked",
      vault: { secretKey: "a".repeat(64) },
      kdfMode: "password",
    },
    walletAddress: "0x1111111111111111111111111111111111111111",
    masterKey: new Uint8Array(32),
    remoteCid: "bafybeid7testvaultcid00000000000000000000000000000000000000000",
    getSyncIdentityAccount: () => ({
      address: "0x1111111111111111111111111111111111111111",
      signMessage: async () => "0xsignature",
    }),
  },
}));

vi.mock("@vaultkeepr/ui", () => ({
  Button: ({ children, ...props }: Record<string, unknown>) =>
    React.createElement("button", props, children as React.ReactNode),
  ConfirmDialog: () => null,
  Input: (props: Record<string, unknown>) => React.createElement("input", props),
  SectionHeader: ({ title }: { title: string }) => React.createElement("h2", null, title),
  useToasts: () => ({ push: (message: string) => state.toasts.push(message) }),
}));

vi.mock("@/lib/vault-web/useVault", () => ({
  useVault: () => state.vault,
}));

vi.mock("@vaultkeepr/smart-account", () => ({
  computeSmartAccountAddress: async (account: { address: string }) => account.address,
  createVaultSmartAccount: async () => ({}),
}));

vi.mock("@vaultkeepr/legacy", () => ({
  isLegacyContractConfigured: () => true,
  isPlaceholderEnvelopeCid: () => false,
  revokeLegacyOnChain: async () => "0xrevoke",
  sendHeartbeatOnChain: async () => "0xheartbeat",
}));

vi.mock("@/lib/legacyArmClient", () => ({ armWebLegacy: vi.fn() }));

import { VaultLocaleProvider } from "../i18n";
import { LegacySwitchPanel } from "./LegacySwitchPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  state.active = false;
  state.blockNumber = 1;
  state.toasts = [];
  localStorage.clear();
  localStorage.setItem(
    "vaultKeeperLegacyClaims",
    JSON.stringify({
      [OWNER.toLowerCase()]: {
        envelopeCid: "bafybeid7testenvelopecid0000000000000000000000000000000000000",
        createdAt: Date.now(),
        claims: [
          {
            address: CLAIM_ADDRESS,
            label: "Ada",
            claimUrl: `https://app.test/legacy/claim#${"x".repeat(32)}`,
          },
        ],
      },
    }),
  );
  localStorage.setItem(
    "vaultKeeperLegacyBeneficiaries",
    JSON.stringify([{ id: "b1", label: "Alice", email: "a@b.co" }]),
  );
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        active: state.active,
        configured: true,
        blockNumber: state.blockNumber++,
        registeredAt: 1,
        daysRemaining: 30,
        envelopeCid: "bafybeid7testenvelopecid0000000000000000000000000000000000000",
      }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    )) as typeof fetch;
});

afterEach(() => {
  if (root) {
    act(() => root?.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  globalThis.fetch = originalFetch;
  localStorage.clear();
});

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function mount(locale: "en" | "fr", premium: { isPremium: boolean } = { isPremium: true }): Promise<HTMLDivElement> {
  localStorage.setItem("vk-vault-locale", locale);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  const current = container;
  await act(async () => {
    root?.render(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(LegacySwitchPanel, { premium }),
      ),
    );
    await Promise.resolve();
  });
  await flush();
  return current;
}

describe("LegacySwitchPanel heir link notice", () => {
  for (const [locale, expected] of [["en", EN_NOTICE], ["fr", FR_NOTICE]] as const) {
    it(`shows the exact ${locale.toUpperCase()} notice before arming and provides it again with the shared claim link`, async () => {
      const view = await mount(locale);
      const beforeArming = view.querySelector('[data-testid="legacy-link-notice"]');
      const activate = view.querySelector('[data-testid="legacy-activate"]');
      expect(beforeArming?.textContent).toBe(expected);
      expect(activate).not.toBeNull();
      // While the status is inactive, no revocable heir link is offered as copyable.
      expect(view.querySelector('[data-testid="legacy-claim-copy-0x2222222222222222222222222222222222222222"]')).toBeNull();
      // The notice is rendered before the arm button in document order.
      expect(
        beforeArming!.compareDocumentPosition(activate!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Once the chain confirms the envelope active, the notice is shown again with the shared claim link.
      act(() => root?.unmount());
      root = null;
      container?.remove();
      container = null;
      state.active = true;
      const activeView = await mount(locale);
      const inShare = activeView.querySelector('[data-testid="legacy-link-notice-share"]');
      expect(inShare?.textContent).toBe(expected);
      expect(activeView.querySelector('[data-testid="legacy-claim-copy-0x2222222222222222222222222222222222222222"]')).not.toBeNull();

      const added = [...activeView.querySelectorAll('[data-testid="legacy-link-notice"], [data-testid="legacy-link-notice-share"]')]
        .map((node) => node.textContent ?? "")
        .join(" ");
      expect(added).not.toMatch(/wallet|portefeuille/i);
      expect(added).not.toMatch(/[\u2014\u2013]/);
    });
  }
});

describe("LegacySwitchPanel Premium restriction", () => {
  it("shows the Premium paywall to a free account without an active legacy and hides activation", async () => {
    const view = await mount("en", { isPremium: false });
    expect(view.querySelector('[data-testid="legacy-premium-required"]')).not.toBeNull();
    expect(view.textContent).toContain("Digital legacy requires Premium.");
    expect(view.querySelector('[data-testid="legacy-activate"]')).toBeNull();
    expect(view.querySelector('[data-testid="legacy-beneficiary-add"]')).toBeNull();
  });

  it("keeps consultation and revocation for a free account with an active legacy, without allowing changes", async () => {
    state.active = true;
    const view = await mount("en", { isPremium: false });
    expect(view.querySelector('[data-testid="legacy-premium-readonly"]')).not.toBeNull();
    expect(view.querySelector('[data-testid="legacy-revoke"]')).not.toBeNull();
    expect(view.querySelector('[data-testid="legacy-heartbeat"]')).toBeNull();
    expect(view.querySelector('[data-testid="legacy-activate"]')).toBeNull();
    expect(view.querySelector('[data-testid="legacy-beneficiary-add"]')).toBeNull();
    expect(view.querySelector('[data-testid="legacy-beneficiary-remove-b1"]')).toBeNull();
    expect(view.querySelector('[data-testid="legacy-claim-copy-0x2222222222222222222222222222222222222222"]')).not.toBeNull();
  });

  it("keeps activation controls for a Premium account", async () => {
    const view = await mount("en", { isPremium: true });
    expect(view.querySelector('[data-testid="legacy-premium-required"]')).toBeNull();
    expect(view.querySelector('[data-testid="legacy-activate"]')).not.toBeNull();
  });

  it("sends a dated owner proof with invitation requests", async () => {
    const sent: Array<Record<string, any>> = [];
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes("/api/legacy/invite")) {
        sent.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, any>);
        return new Response(JSON.stringify({ emailSent: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ active: false, configured: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    const view = await mount("en", { isPremium: true });
    const button = view.querySelector('[data-testid="legacy-invite-email-b1"]') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    await act(async () => {
      button!.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(sent[0]?.walletAddress).toBe(OWNER);
    expect(sent[0]?.ownerAddress).toBe(OWNER);
    expect(sent[0]?.signature).toBe("0xsignature");
    expect(sent[0]?.message).toContain(`:${OWNER}:legacy-invite:`);
  });
});
