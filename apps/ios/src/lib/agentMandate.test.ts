import { describe, it, expect, vi } from "vitest";
import {
  AGENT_MANDATE_MANUAL_PRESET_ID,
  DEFAULT_AGENT_MANDATE_TTL_MS,
  InterpreterBinRefusedError,
  buildAgentMandateRequest,
  decryptFromPair,
  derivePairSecret,
  generatePairKeypair,
  openAgentMandate,
  type AgentMandateFile,
  type VaultEntry
} from "@vaultkeepr/core";
import {
  canIssueMandate,
  createAgentMandate,
  defaultUrlPrefixesForEntry,
  fetchAgentMandateSession,
  issueAndSendAgentMandate,
  mandateEntries,
  mandatePrefillFromRequest,
  mandateReviewFromPrefill,
  parseArgvPrefix,
  prefixMismatchedEntries,
  sendAgentMandate,
  toAllowedCommands,
  type AgentMandateSession,
  type AgentMandateSelection,
  type PairFetch
} from "./agentMandate";

const SESSION: AgentMandateSession = {
  sessionId: "11111111-2222-3333-4444-555555555555",
  agentPublicKeyHex: generatePairKeypair().publicKeyHex,
  agentDeviceName: "VaultKeepR agent CLI"
};

function entry(id: string, overrides: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id,
    url: "https://github.com",
    username: "octocat",
    password: "Sup3r-Secret-Value",
    totpSecret: "JBSWY3DPEHPK3PXP",
    notes: "note-privee-du-coffre",
    ...overrides
  };
}

function selection(
  entryId: string,
  bin: string,
  argvPrefix = "",
  preset = AGENT_MANDATE_MANUAL_PRESET_ID
): AgentMandateSelection {
  return { entryId, preset, bin, argvPrefix };
}

/** Captures the single relay call and answers 200 without touching network. */
function captureFetch() {
  const calls: { url: string; init?: { body?: string } }[] = [];
  const fetchImpl: PairFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      json: async () => ({})
    };
  };
  return { calls, fetchImpl };
}

describe("agentMandate — allowlist helpers", () => {
  it("parses a whitespace separated argv prefix", () => {
    expect(parseArgvPrefix("  api   v1 ")).toEqual(["api", "v1"]);
    expect(parseArgvPrefix("   ")).toBeUndefined();
    expect(parseArgvPrefix("")).toBeUndefined();
  });

  it("maps a selection to the core allowlist rule", () => {
    expect(toAllowedCommands([selection("e1", " gh ", "api")])).toEqual([
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] }
    ]);
    expect(toAllowedCommands([selection("e1", "gh")])).toEqual([
      { entryId: "e1", bin: "gh" }
    ]);
  });

  it("refuses to issue without a selected entry", () => {
    expect(canIssueMandate([])).toBe(false);
  });

  it("refuses to issue while a selected entry has no binary", () => {
    expect(canIssueMandate([selection("e1", "   ")])).toBe(false);
    expect(canIssueMandate([selection("e1", "gh"), selection("e2", "")])).toBe(false);
  });

  it("allows issuing once every selected entry names its binary", () => {
    expect(canIssueMandate([selection("e1", "gh"), selection("e2", "curl")])).toBe(true);
  });
});

describe("agentMandate — presets and interpreter blacklist", () => {
  it("accepts a manual tool but refuses an interpreter at the issue gate", () => {
    expect(canIssueMandate([selection("e1", "gh")])).toBe(true);
    expect(canIssueMandate([selection("e1", "bash")])).toBe(false);
    expect(canIssueMandate([selection("e1", "/bin/sh")])).toBe(false);
    expect(canIssueMandate([selection("e1", "python3")])).toBe(false);
  });

  it("treats a known preset as issuable even with empty manual fields", () => {
    const preset = selection("e1", "", "", "github");
    expect(canIssueMandate([preset])).toBe(true);
    // An unknown preset is not issuable.
    expect(canIssueMandate([selection("e1", "", "", "nope")])).toBe(false);
  });

  it("expands a preset into one rule per bundled binary, with domains", () => {
    expect(toAllowedCommands([selection("e1", "", "", "github")])).toEqual([
      { entryId: "e1", bin: "gh" },
      {
        entryId: "e1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.github.com"]
      }
    ]);
    expect(toAllowedCommands([selection("e2", "", "", "ai-apis")])).toEqual([
      {
        entryId: "e2",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.openai.com", "https://api.anthropic.com"]
      }
    ]);
  });

  it("keeps the manual path unchanged", () => {
    expect(toAllowedCommands([selection("e1", " gh ", "api")])).toEqual([
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] }
    ]);
  });

  it("refuses to issue a manual interpreter mandate", () => {
    expect(() =>
      createAgentMandate({
        session: SESSION,
        vaultEntries: [entry("e1")],
        selections: [selection("e1", "bash")]
      })
    ).toThrow(InterpreterBinRefusedError);
  });
});

describe("agentMandate — issuance", () => {
  it("calls issueAgentMandate with the complete scope (entries, allowlist, ttl)", () => {
    const fakeFile: AgentMandateFile = {
      version: 1,
      kind: "agent-mandate",
      issuerPublicKey: "aa",
      box: "bb"
    };
    const issueMandate = vi.fn(() => fakeFile);
    const vaultEntries = [entry("e1"), entry("e2"), entry("e3")];
    const selections = [
      selection("e1", "gh", "api"),
      selection("e3", "curl", "")
    ];

    const issued = createAgentMandate({
      session: SESSION,
      vaultEntries,
      selections,
      ttlMs: 7 * 24 * 60 * 60 * 1000,
      now: 1_700_000_000_000,
      issueMandate
    });

    expect(issueMandate).toHaveBeenCalledTimes(1);
    const [recipientKey, options] = issueMandate.mock.calls[0] as unknown as [
    string,
    {
      agent: string;
      entries: VaultEntry[];
      ttlMs: number;
      now: number;
      allowedCommands: unknown;
    }];

    expect(recipientKey).toBe(SESSION.agentPublicKeyHex);
    expect(options.agent).toBe(SESSION.agentDeviceName);
    // Only the selected entries travel, in selection order.
    expect(options.entries.map((e) => e.id)).toEqual(["e1", "e3"]);
    expect(options.ttlMs).toBe(7 * 24 * 60 * 60 * 1000);
    expect(options.now).toBe(1_700_000_000_000);
    expect(options.allowedCommands).toEqual([
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] },
      { entryId: "e3", bin: "curl" }
    ]);
    expect(issued.file).toBe(fakeFile);
    expect(issued.expiresAt).toBe(1_700_000_000_000 + 7 * 24 * 60 * 60 * 1000);
  });

  it("refuses an entry id that is not in the vault", () => {
    expect(() =>
    createAgentMandate({
      session: SESSION,
      vaultEntries: [entry("e1")],
      selections: [selection("missing", "gh")]
    })
    ).toThrow("entrée introuvable dans le coffre");
  });

  it("propagates a custom ttl into the sealed payload", () => {
    const agent = generatePairKeypair();
    const session: AgentMandateSession = {
      ...SESSION,
      agentPublicKeyHex: agent.publicKeyHex
    };
    const now = 1_700_000_000_000;
    const ttlMs = 3 * 24 * 60 * 60 * 1000;

    const issued = createAgentMandate({
      session,
      vaultEntries: [entry("e1")],
      selections: [selection("e1", "gh", "api")],
      ttlMs,
      now
    });

    const payload = openAgentMandate(issued.file, agent.privateKey, { now });
    expect(payload.issuedAt).toBe(now);
    expect(payload.expiresAt).toBe(now + ttlMs);
    expect(issued.expiresAt).toBe(payload.expiresAt);
    expect(payload.agent).toBe(session.agentDeviceName);
    expect(payload.scope.entries).toEqual(["e1"]);
    expect(payload.scope.allowedCommands).toEqual([
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] }
    ]);
  });

  it("defaults to the 30 day mandate ttl", () => {
    const agent = generatePairKeypair();
    const session: AgentMandateSession = {
      ...SESSION,
      agentPublicKeyHex: agent.publicKeyHex
    };
    const now = 1_700_000_000_000;

    const issued = createAgentMandate({
      session,
      vaultEntries: [entry("e1")],
      selections: [selection("e1", "gh")],
      now
    });

    expect(issued.expiresAt).toBe(now + DEFAULT_AGENT_MANDATE_TTL_MS);
    const payload = openAgentMandate(issued.file, agent.privateKey, { now });
    expect(payload.expiresAt - payload.issuedAt).toBe(DEFAULT_AGENT_MANDATE_TTL_MS);
  });
});

describe("agentMandate — relay transport", () => {
  it("posts only the sealed mandate to the pair session", async () => {
    const agent = generatePairKeypair();
    const session: AgentMandateSession = {
      ...SESSION,
      agentPublicKeyHex: agent.publicKeyHex
    };
    const { calls, fetchImpl } = captureFetch();

    await issueAndSendAgentMandate({
      session,
      vaultEntries: [entry("e1")],
      selections: [selection("e1", "gh", "api")],
      now: 1_700_000_000_000,
      fetchImpl
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      `https://app.vaultkeepr.xyz/api/pair/${session.sessionId}`
    );
    const body = JSON.parse(calls[0].init?.body ?? "{}") as {
      sourcePublicKeyHex?: string;
      encryptedPayload?: string;
    };
    expect(typeof body.sourcePublicKeyHex).toBe("string");
    expect(body.sourcePublicKeyHex).toMatch(/^[0-9a-f]{130}$/);
    expect(typeof body.encryptedPayload).toBe("string");
    expect(body.encryptedPayload).toMatch(/^[0-9a-f]+$/);
    // Nothing else is sent: the relay never sees a vault field name.
    expect(Object.keys(body).sort()).toEqual([
      "encryptedPayload",
      "sourcePublicKeyHex"
    ]);
  });

  it("never sends a vault secret in clear text to the relay", async () => {
    const agent = generatePairKeypair();
    const sender = generatePairKeypair();
    const session: AgentMandateSession = {
      ...SESSION,
      agentPublicKeyHex: agent.publicKeyHex
    };
    const { calls, fetchImpl } = captureFetch();
    const secretEntry = entry("e1");

    const issued = await issueAndSendAgentMandate({
      session,
      vaultEntries: [secretEntry],
      selections: [selection("e1", "gh", "api")],
      now: 1_700_000_000_000,
      fetchImpl,
      keypair: sender
    });

    const rawBody = calls[0].init?.body ?? "";
    for (const secret of [
      secretEntry.password,
      secretEntry.totpSecret as string,
      secretEntry.notes as string,
      "password",
      "totpSecret"
    ]) {
      expect(rawBody).not.toContain(secret);
    }

    // The negative assertion above is only meaningful if the entry really
    // travelled: the wire payload opens to the same sealed mandate, and that
    // mandate opens to the entry with the agent key.
    const envelope = JSON.parse(rawBody) as { encryptedPayload: string };
    const wireJson = decryptFromPair(
      envelope.encryptedPayload,
      derivePairSecret(sender.privateKey, session.agentPublicKeyHex)
    );
    expect(JSON.parse(wireJson)).toEqual(issued.file);

    const opened = openAgentMandate(issued.file, agent.privateKey, {
      now: 1_700_000_000_000
    });
    expect(opened.entries[0].password).toBe(secretEntry.password);
  });

  it("surfaces a refused relay write", async () => {
    const fetchImpl: PairFetch = async () => ({
      ok: false,
      status: 404,
      json: async () => ({})
    });
    const issued = createAgentMandate({
      session: SESSION,
      vaultEntries: [entry("e1")],
      selections: [selection("e1", "gh")]
    });
    await expect(
      sendAgentMandate({ session: SESSION, file: issued.file, fetchImpl })
    ).rejects.toThrow("envoi du mandat refusé (HTTP 404)");
  });
});

describe("agentMandate — pair session lookup", () => {
  function sessionFetch(answer: unknown, status = 200): PairFetch {
    return async () => ({ ok: status < 400, status, json: async () => answer });
  }

  it("returns the CLI device name used as agent", async () => {
    const session = await fetchAgentMandateSession({
      sessionId: SESSION.sessionId,
      expectedPublicKeyHex: SESSION.agentPublicKeyHex,
      fetchImpl: sessionFetch({
        mode: "receive",
        targetPublicKeyHex: SESSION.agentPublicKeyHex,
        targetDeviceName: "  VaultKeepR agent CLI "
      })
    });
    expect(session).toEqual({
      sessionId: SESSION.sessionId,
      agentPublicKeyHex: SESSION.agentPublicKeyHex,
      agentDeviceName: "VaultKeepR agent CLI"
    });
  });

  it("refuses a relay session whose key differs from the QR", async () => {
    await expect(
      fetchAgentMandateSession({
        sessionId: SESSION.sessionId,
        expectedPublicKeyHex: SESSION.agentPublicKeyHex,
        fetchImpl: sessionFetch({
          mode: "receive",
          targetPublicKeyHex: generatePairKeypair().publicKeyHex,
          targetDeviceName: "VaultKeepR agent CLI"
        })
      })
    ).rejects.toThrow("la clé du QR ne correspond pas à la session pair");
  });

  it("refuses a session that is not waiting for a payload", async () => {
    await expect(
      fetchAgentMandateSession({
        sessionId: SESSION.sessionId,
        expectedPublicKeyHex: SESSION.agentPublicKeyHex,
        fetchImpl: sessionFetch({
          mode: "send",
          targetPublicKeyHex: SESSION.agentPublicKeyHex,
          targetDeviceName: "VaultKeepR agent CLI"
        })
      })
    ).rejects.toThrow("ce QR n'attend pas de mandat");
  });

  it("reports an expired session", async () => {
    await expect(
      fetchAgentMandateSession({
        sessionId: SESSION.sessionId,
        expectedPublicKeyHex: SESSION.agentPublicKeyHex,
        fetchImpl: sessionFetch({ error: "Session not found" }, 404)
      })
    ).rejects.toThrow("session pair expirée");
  });

  it("carries the mandate request sent by the terminal (option A)", async () => {
    const request = buildAgentMandateRequest({
      now: 1_700_000_000_000,
      ttlDays: 7,
      entries: [
        { entryId: "entry-openrouter", bin: "vaultkeeper-agent-http", urlPrefixes: ["https://openrouter.ai"] }
      ]
    });
    const session = await fetchAgentMandateSession({
      sessionId: SESSION.sessionId,
      expectedPublicKeyHex: SESSION.agentPublicKeyHex,
      fetchImpl: sessionFetch({
        mode: "receive",
        targetPublicKeyHex: SESSION.agentPublicKeyHex,
        targetDeviceName: "VaultKeepR agent CLI",
        request
      })
    });
    expect(session.request).toEqual(request);
  });

  it("drops a malformed request and keeps the manual flow (fail-closed)", async () => {
    const session = await fetchAgentMandateSession({
      sessionId: SESSION.sessionId,
      expectedPublicKeyHex: SESSION.agentPublicKeyHex,
      fetchImpl: sessionFetch({
        mode: "receive",
        targetPublicKeyHex: SESSION.agentPublicKeyHex,
        targetDeviceName: "VaultKeepR agent CLI",
        request: { kind: "agent-mandate-request", version: 1, entries: "nope" }
      })
    });
    expect(session.request).toBeUndefined();
    expect(session.agentDeviceName).toBe("VaultKeepR agent CLI");
  });
});

describe("agentMandate — terminal request prefill (option A)", () => {
  it("prefills the selection and the lifetime from the request", () => {
    const request = buildAgentMandateRequest({
      now: 1_700_000_000_000,
      ttlDays: 7,
      entries: [
        {
          entryId: "entry-openrouter",
          bin: "vaultkeeper-agent-http",
          argvPrefix: ["api", "v1"],
          urlPrefixes: ["https://openrouter.ai"]
        },
        { entryId: "entry-github", bin: "gh" }
      ]
    });
    const vaultEntries = [
      entry("entry-openrouter", { folder: "api", title: "OpenRouter", url: "https://openrouter.ai/api/v1", username: "" }),
      entry("entry-github", { folder: "api", title: "GitHub", url: "https://github.com", username: "" })
    ];
    const prefill = mandatePrefillFromRequest(request, vaultEntries);
    expect(prefill).not.toBeNull();
    expect(prefill?.ttlDays).toBe(7);
    expect(prefill?.missingEntryIds).toEqual([]);
    expect(prefill?.selections["entry-openrouter"]).toEqual({
      entryId: "entry-openrouter",
      preset: AGENT_MANDATE_MANUAL_PRESET_ID,
      bin: "vaultkeeper-agent-http",
      argvPrefix: "api v1",
      urlPrefixes: "https://openrouter.ai"
    });
    // No prefixes in the request: the entry service URL is the default,
    // exactly like a manual selection.
    expect(prefill?.selections["entry-github"]).toEqual({
      entryId: "entry-github",
      preset: AGENT_MANDATE_MANUAL_PRESET_ID,
      bin: "gh",
      argvPrefix: "",
      urlPrefixes: "https://github.com"
    });
  });

  it("reports requested entries missing from this vault instead of inventing them", () => {
    const request = buildAgentMandateRequest({
      entries: [
        { entryId: "entry-known", bin: "gh" },
        { entryId: "entry-unknown", bin: "gh" }
      ]
    });
    const prefill = mandatePrefillFromRequest(request, [entry("entry-known", { folder: "api", title: "Known" })]);
    expect(Object.keys(prefill?.selections ?? {})).toEqual(["entry-known"]);
    expect(prefill?.missingEntryIds).toEqual(["entry-unknown"]);
  });

  it("returns null without a request: the manual flow is unchanged", () => {
    expect(mandatePrefillFromRequest(undefined, [entry("e1", { folder: "api" })])).toBeNull();
  });

  const openrouter = () =>
    entry("entry-openrouter", {
      folder: "api",
      title: "OpenRouter",
      url: "https://openrouter.ai/api/v1",
      username: ""
    });

  it("auto-corrects mismatched requested domains to the entry service URL", () => {
    // Justin's live mismatch: the AI preset's domains do not cover openrouter.ai.
    const request = buildAgentMandateRequest({
      entries: [
        {
          entryId: "entry-openrouter",
          bin: "vaultkeepr-agent-http",
          urlPrefixes: ["https://api.openai.com", "https://api.anthropic.com"]
        }
      ]
    });
    const prefill = mandatePrefillFromRequest(request, [openrouter()]);
    expect(prefill).not.toBeNull();
    // The field is pre-filled with the entry's own origin …
    expect(prefill?.selections["entry-openrouter"]?.urlPrefixes).toBe("https://openrouter.ai");
    // … and the replaced list stays visible as a suggestion.
    expect(prefill?.prefixAdjustments).toEqual([
      {
        entryId: "entry-openrouter",
        suggestedPrefixes: ["https://api.openai.com", "https://api.anthropic.com"]
      }
    ]);
    // The sealed rule carries the corrected domain, not the preset's.
    expect(toAllowedCommands(Object.values(prefill?.selections ?? {}))).toEqual([
      {
        entryId: "entry-openrouter",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://openrouter.ai"]
      }
    ]);
  });

  it("keeps requested domains untouched when they already cover the entry URL", () => {
    const request = buildAgentMandateRequest({
      entries: [
        {
          entryId: "entry-openrouter",
          bin: "vaultkeepr-agent-http",
          urlPrefixes: ["https://openrouter.ai"]
        }
      ]
    });
    const prefill = mandatePrefillFromRequest(request, [openrouter()]);
    expect(prefill?.selections["entry-openrouter"]?.urlPrefixes).toBe("https://openrouter.ai");
    expect(prefill?.prefixAdjustments).toEqual([]);
  });

  it("round-trips a mismatched request through the relay into corrected domains", async () => {
    const request = buildAgentMandateRequest({
      entries: [
        {
          entryId: "entry-openrouter",
          bin: "vaultkeepr-agent-http",
          urlPrefixes: ["https://api.openai.com"]
        }
      ]
    });
    const session = await fetchAgentMandateSession({
      sessionId: SESSION.sessionId,
      expectedPublicKeyHex: SESSION.agentPublicKeyHex,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          mode: "receive",
          targetPublicKeyHex: SESSION.agentPublicKeyHex,
          targetDeviceName: "VaultKeepR agent CLI",
          request
        })
      })
    });
    const prefill = mandatePrefillFromRequest(session.request, [openrouter()]);
    expect(prefill?.selections["entry-openrouter"]?.urlPrefixes).toBe("https://openrouter.ai");
    expect(prefill?.prefixAdjustments[0]?.suggestedPrefixes).toEqual(["https://api.openai.com"]);
  });
});

describe("agentMandate — request review card (review then sign)", () => {
  const apiEntry = () =>
    entry("entry-openrouter", {
      folder: "api",
      title: "OpenRouter",
      url: "https://openrouter.ai/api/v1",
      username: ""
    });
  const loginEntry = () =>
    entry("entry-github", { folder: "identifiants", url: "https://github.com", username: "octocat" });

  it("describes every requested entry with label, kind, domains, binary and ttl", () => {
    const request = buildAgentMandateRequest({
      ttlDays: 7,
      entries: [
        {
          entryId: "entry-openrouter",
          bin: "vaultkeepr-agent-http",
          argvPrefix: ["api", "v1"],
          urlPrefixes: ["https://openrouter.ai"]
        },
        { entryId: "entry-github", bin: "gh" }
      ]
    });
    const vaultEntries = [apiEntry(), loginEntry()];
    const prefill = mandatePrefillFromRequest(request, vaultEntries);
    const review = mandateReviewFromPrefill(prefill!, vaultEntries);

    expect(review.ttlDays).toBe(7);
    expect(review.missingEntryIds).toEqual([]);
    expect(review.domainsAdjusted).toBe(false);
    expect(review.rows).toEqual([
      {
        entryId: "entry-openrouter",
        label: "OpenRouter",
        kind: "api",
        domains: "https://openrouter.ai",
        bin: "vaultkeepr-agent-http",
        argvPrefix: "api v1",
        suggestedDomains: undefined
      },
      {
        entryId: "entry-github",
        label: "Github",
        kind: "login",
        domains: "https://github.com",
        bin: "gh",
        argvPrefix: "",
        suggestedDomains: undefined
      }
    ]);
    // The card can be signed as-is: the review and the issue gate agree.
    expect(canIssueMandate(Object.values(prefill!.selections))).toBe(true);
  });

  it("shows the auto-adjusted domains and keeps the requested list as a suggestion", () => {
    const request = buildAgentMandateRequest({
      entries: [
        {
          entryId: "entry-openrouter",
          bin: "vaultkeepr-agent-http",
          urlPrefixes: ["https://api.openai.com"]
        }
      ]
    });
    const vaultEntries = [apiEntry()];
    const review = mandateReviewFromPrefill(
      mandatePrefillFromRequest(request, vaultEntries)!,
      vaultEntries
    );
    expect(review.domainsAdjusted).toBe(true);
    // The row shows the domain the mandate will seal, never the replaced one.
    expect(review.rows[0]?.domains).toBe("https://openrouter.ai");
    expect(review.rows[0]?.suggestedDomains).toEqual(["https://api.openai.com"]);
  });

  it("reports requested entries missing from the vault instead of inventing rows", () => {
    const request = buildAgentMandateRequest({
      entries: [
        { entryId: "entry-github", bin: "gh" },
        { entryId: "entry-unknown", bin: "gh" }
      ]
    });
    const vaultEntries = [loginEntry()];
    const review = mandateReviewFromPrefill(
      mandatePrefillFromRequest(request, vaultEntries)!,
      vaultEntries
    );
    expect(review.rows.map((row) => row.entryId)).toEqual(["entry-github"]);
    expect(review.missingEntryIds).toEqual(["entry-unknown"]);
  });

  it("never exposes a vault secret in the review payload", () => {
    const request = buildAgentMandateRequest({
      entries: [{ entryId: "entry-github", bin: "gh" }]
    });
    const vaultEntries = [loginEntry()];
    const review = mandateReviewFromPrefill(
      mandatePrefillFromRequest(request, vaultEntries)!,
      vaultEntries
    );
    const serialized = JSON.stringify(review);
    // Scope only: no password, no TOTP, no notes from the entry.
    expect(serialized).not.toContain("Sup3r-Secret-Value");
    expect(serialized).not.toContain("JBSWY3DPEHPK3PXP");
    expect(serialized).not.toContain("note-privee-du-coffre");
  });
});

describe("agentMandate — API entries, prefix defaults and mismatch warning", () => {
  const apiEntry = (id: string, url: string, overrides: Partial<VaultEntry> = {}): VaultEntry =>
    entry(id, { folder: "api", title: "OpenRouter", url, username: "", ...overrides });

  it("lists only the api category unless show-all is on, and never a passkey", () => {
    const entries = [
      entry("login-1"),
      apiEntry("api-1", "https://openrouter.ai"),
      entry("login-2"),
      // The CLI kind rule: `type: "api"` wins over the folder.
      Object.assign(entry("api-typed", { folder: "identifiants" }), { type: "api" }),
      Object.assign(entry("passkey-1"), { type: "passkey" })
    ];
    expect(mandateEntries(entries, false).map((e) => e.id)).toEqual(["api-1", "api-typed"]);
    // API first, then the other non-passkey kinds — same order as the CLI list.
    expect(mandateEntries(entries, true).map((e) => e.id)).toEqual([
      "api-1",
      "api-typed",
      "login-1",
      "login-2"
    ]);
  });

  it("defaults the allowed-domains field from the entry service url", () => {
    expect(defaultUrlPrefixesForEntry(apiEntry("api-1", "https://openrouter.ai/api/v1"))).toBe(
      "https://openrouter.ai"
    );
    expect(defaultUrlPrefixesForEntry(apiEntry("api-2", ""))).toBe("");
  });

  it("puts the entry domain on the manual rule and keeps blank input unrestricted", () => {
    expect(
      toAllowedCommands([
        { entryId: "api-1", preset: AGENT_MANDATE_MANUAL_PRESET_ID, bin: "vaultkeepr-agent-http", argvPrefix: "", urlPrefixes: "https://api.openrouter.ai" }
      ])
    ).toEqual([
      {
        entryId: "api-1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.openrouter.ai"]
      }
    ]);
    expect(
      toAllowedCommands([
        { entryId: "api-1", preset: AGENT_MANDATE_MANUAL_PRESET_ID, bin: "gh", argvPrefix: "api", urlPrefixes: "  " }
      ])
    ).toEqual([{ entryId: "api-1", bin: "gh", argvPrefix: ["api"] }]);
  });

  it("merges the entry domain into the HTTP preset rules without duplicates", () => {
    expect(
      toAllowedCommands([
        {
          entryId: "api-1",
          preset: "ai-apis",
          bin: "",
          argvPrefix: "",
          urlPrefixes: "https://api.openai.com, https://openrouter.ai"
        }
      ])
    ).toEqual([
      {
        entryId: "api-1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: [
          "https://api.openai.com",
          "https://api.anthropic.com",
          "https://openrouter.ai"
        ]
      }
    ]);
  });

  it("flags the entries whose own url is outside the final prefixes", () => {
    const openrouter = apiEntry("api-1", "https://openrouter.ai");
    const stripe = apiEntry("api-2", "https://api.stripe.com");
    const commands = toAllowedCommands([
      {
        entryId: "api-1",
        preset: "stripe",
        bin: "",
        argvPrefix: "",
        urlPrefixes: "https://api.stripe.com"
      },
      { entryId: "api-2", preset: "stripe", bin: "", argvPrefix: "" }
    ]);
    expect(prefixMismatchedEntries([openrouter, stripe], commands).map((e) => e.id)).toEqual([
      "api-1"
    ]);
  });

  it("does not warn when the entry has no service url or no restriction", () => {
    const noUrl = apiEntry("api-1", "");
    const login = entry("login-1", { url: "" });
    const commands = toAllowedCommands([
      { entryId: "login-1", preset: AGENT_MANDATE_MANUAL_PRESET_ID, bin: "gh", argvPrefix: "", urlPrefixes: "" }
    ]);
    expect(prefixMismatchedEntries([noUrl, login], commands)).toEqual([]);
  });

  it("seals the prefix defaults into the issued mandate allowlist", () => {
    const fakeFile: AgentMandateFile = {
      version: 1,
      kind: "agent-mandate",
      issuerPublicKey: "aa",
      box: "bb"
    };
    const issueMandate = vi.fn(
      (_key: string, _options: { allowedCommands?: unknown }) => fakeFile
    );
    const entries = [apiEntry("api-1", "https://api.openrouter.ai")];
    const issued = createAgentMandate({
      session: SESSION,
      vaultEntries: entries,
      selections: [
        {
          entryId: "api-1",
          preset: AGENT_MANDATE_MANUAL_PRESET_ID,
          bin: "vaultkeepr-agent-http",
          argvPrefix: "",
          urlPrefixes: defaultUrlPrefixesForEntry(entries[0])
        }
      ],
      issueMandate
    });
    const options = issueMandate.mock.calls[0][1];
    expect(options.allowedCommands).toEqual([
      {
        entryId: "api-1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.openrouter.ai"]
      }
    ]);
    expect(issued.file).toBe(fakeFile);
  });
});
