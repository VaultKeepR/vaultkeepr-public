import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AgentMandatePanel } from "./AgentMandatePanel";
import {
  decryptFromPair,
  derivePairSecret,
  generatePairKeypair,
  openAgentMandate
} from "@vaultkeepr/core";

const useVaultMock = vi.fn();
const useLocaleMock = vi.fn();

vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => useLocaleMock()
}));

const AGENT_KEY = generatePairKeypair();
const SESSION_ID = "11111111-2222-3333-4444-555555555555";
const URI = `vk-pair://${SESSION_ID}/${AGENT_KEY.publicKeyHex}`;

const API_ENTRY = {
  id: "api-1",
  url: "https://openrouter.ai/api/v1",
  username: "",
  password: "sk-or-v1-secret-value",
  folder: "api",
  title: "OpenRouter"
};

describe("AgentMandatePanel — paste URI and issue a sealed mandate", () => {
  const calls: { url: string; init?: { method?: string; body?: string } }[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
    useLocaleMock.mockReturnValue({
      t: (k: string) => k,
      locale: "fr"
    });
    useVaultMock.mockReturnValue({
      entries: [API_ENTRY]
    });
    vi.stubGlobal("fetch", async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, init });
      if (init?.method === "POST") {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          mode: "receive",
          targetPublicKeyHex: AGENT_KEY.publicKeyHex,
          targetDeviceName: "VaultKeepR agent CLI"
        })
      };
    });
  });

  it("refuses a garbage URI without any relay call (fail-closed)", async () => {
    render(<AgentMandatePanel />);
    fireEvent.change(screen.getByPlaceholderText("vk-pair://…"), {
      target: { value: "not-a-uri" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Analyser/ }));

    expect(await screen.findByText(/URI pair invalide/)).toBeDefined();
    expect(calls).toHaveLength(0);
  });

  it("reads the session, seals the selected entry and posts only the sealed blob", async () => {
    render(<AgentMandatePanel />);
    fireEvent.change(screen.getByPlaceholderText("vk-pair://…"), {
      target: { value: URI }
    });
    fireEvent.click(screen.getByRole("button", { name: /Analyser/ }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].url).toBe(`https://app.vaultkeepr.xyz/api/pair/${SESSION_ID}`);

    // Select the API entry, name the allowed binary, then issue.
    await waitFor(() => expect(screen.getByText("OpenRouter")).toBeDefined());
    fireEvent.click(screen.getByRole("checkbox", { name: /OpenRouter/ }));
    const binInput = await screen.findByPlaceholderText("vaultkeepr-agent-http");
    fireEvent.change(binInput, { target: { value: "vaultkeepr-agent-http" } });

    fireEvent.click(screen.getByRole("button", { name: /agentMandate.issue/ }));

    await waitFor(() => expect(calls).toHaveLength(2));
    const post = calls[1];
    expect(post.url).toBe(`https://app.vaultkeepr.xyz/api/pair/${SESSION_ID}`);
    expect(post.init?.method).toBe("POST");

    const body = JSON.parse(post.init?.body ?? "{}") as {
      sourcePublicKeyHex?: string;
      encryptedPayload?: string;
    };
    expect(Object.keys(body).sort()).toEqual([
      "encryptedPayload",
      "sourcePublicKeyHex"
    ]);
    expect(body.sourcePublicKeyHex).toMatch(/^[0-9a-f]{130}$/);
    expect(body.encryptedPayload).toMatch(/^[0-9a-f]+$/);

    // The secret never crosses the wire in clear text.
    const rawBody = post.init?.body ?? "";
    expect(rawBody).not.toContain(API_ENTRY.password);
    expect(rawBody).not.toContain("password");
  });

  it("delivers a payload the agent CLI can open with its own key", async () => {
    render(<AgentMandatePanel />);
    fireEvent.change(screen.getByPlaceholderText("vk-pair://…"), {
      target: { value: URI }
    });
    fireEvent.click(screen.getByRole("button", { name: /Analyser/ }));
    await waitFor(() => expect(calls).toHaveLength(1));

    await waitFor(() => expect(screen.getByText("OpenRouter")).toBeDefined());
    fireEvent.click(screen.getByRole("checkbox", { name: /OpenRouter/ }));
    fireEvent.change(await screen.findByPlaceholderText("vaultkeepr-agent-http"), {
      target: { value: "vaultkeepr-agent-http" }
    });
    fireEvent.click(screen.getByRole("button", { name: /agentMandate.issue/ }));
    await waitFor(() => expect(calls).toHaveLength(2));

    const body = JSON.parse(calls[1].init?.body ?? "{}") as {
      sourcePublicKeyHex: string;
      encryptedPayload: string;
    };

    // The CLI decrypts the pair payload with its own private key, exactly
    // like `extractMandateFile` in packages/agent-cli.
    const json = decryptFromPair(
      body.encryptedPayload,
      derivePairSecret(AGENT_KEY.privateKey, body.sourcePublicKeyHex)
    );
    const file = JSON.parse(json);
    expect(file.kind).toBe("agent-mandate");

    // And the sealed mandate opens for the agent key, with the entry scope.
    const payload = openAgentMandate(file, AGENT_KEY.privateKey);
    expect(payload.scope.entries).toEqual(["api-1"]);
    expect(payload.scope.allowedCommands).toEqual([
      {
        entryId: "api-1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://openrouter.ai"]
      }
    ]);
    expect(payload.entries[0].password).toBe(API_ENTRY.password);
  });
});
