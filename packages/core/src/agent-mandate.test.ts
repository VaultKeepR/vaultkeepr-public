import { describe, it, expect } from "vitest";
import { p256 } from "@noble/curves/nist.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { VaultEntry } from "./types";
import {
  DEFAULT_AGENT_MANDATE_TTL_MS,
  getMandateEntry,
  issueAgentMandate,
  openAgentMandate
} from "./agent-mandate";

const NOW = 1_700_000_000_000;

// Fictional entries only, no real credential.
const ENTRY_GITHUB: VaultEntry = {
  id: "e1",
  title: "GitHub token",
  url: "https://github.com",
  username: "justin",
  password: "secret-github"
};

const ENTRY_STRIPE: VaultEntry = {
  id: "e2",
  title: "Stripe test",
  url: "https://stripe.com",
  username: "justin",
  password: "secret-stripe"
};

function agentKeypair() {
  const privateKey = p256.utils.randomSecretKey();
  return { privateKey, publicKeyHex: bytesToHex(p256.getPublicKey(privateKey, false)) };
}

describe("agent mandate v1", () => {
  it("roundtrip: the sealed entry comes back intact", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });

    expect(payload.version).toBe(1);
    expect(payload.agent).toBe("coder");
    expect(payload.scope.entries).toEqual(["e1"]);
    expect(payload.issuedAt).toBe(NOW);
    expect(payload.expiresAt).toBe(NOW + DEFAULT_AGENT_MANDATE_TTL_MS);
    expect(payload.entries).toHaveLength(1);
    expect(payload.entries[0].password).toBe("secret-github");
    expect(getMandateEntry(payload, "e1").password).toBe("secret-github");
  });

  it("refuses an entry outside scope.entries", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });

    expect(() => getMandateEntry(payload, "e2")).toThrow(/outside the mandate scope/);
  });

  it("refuses an expired mandate (expiresAt <= now)", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      ttlMs: 1000,
      now: NOW
    });

    expect(() =>
      openAgentMandate(file, agent.privateKey, { now: NOW + 1001 })
    ).toThrow(/mandate expired/);
    // Boundary: expiresAt itself is already expired.
    expect(() =>
      openAgentMandate(file, agent.privateKey, { now: NOW + 1000 })
    ).toThrow(/mandate expired/);
    // Still valid one millisecond before.
    expect(() =>
      openAgentMandate(file, agent.privateKey, { now: NOW + 999 })
    ).not.toThrow();
  });

  it("refuses a stolen mandate opened with the wrong agent key", () => {
    const agent = agentKeypair();
    const thief = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });

    expect(() => openAgentMandate(file, thief.privateKey, { now: NOW })).toThrow();
  });

  it("refuses a tampered box", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });

    // Flip the last hex nibble of the ciphertext.
    const last = file.box.slice(-1);
    const flipped = last === "0" ? "f" : "0";
    const tampered = { ...file, box: file.box.slice(0, -1) + flipped };

    expect(() => openAgentMandate(tampered, agent.privateKey, { now: NOW })).toThrow();
  });

  it("rotation: a reissued mandate is only readable by the new key", () => {
    const oldAgent = agentKeypair();
    const newAgent = agentKeypair();

    const oldFile = issueAgentMandate(oldAgent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });
    const newFile = issueAgentMandate(newAgent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB, ENTRY_STRIPE],
      now: NOW
    });

    const newPayload = openAgentMandate(newFile, newAgent.privateKey, { now: NOW });
    expect(getMandateEntry(newPayload, "e2").password).toBe("secret-stripe");

    expect(() => openAgentMandate(newFile, oldAgent.privateKey, { now: NOW })).toThrow();
    expect(() => openAgentMandate(oldFile, newAgent.privateKey, { now: NOW })).toThrow();
  });

  it("format: version / kind / issuerPublicKey / box are present", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });

    expect(file.version).toBe(1);
    expect(file.kind).toBe("agent-mandate");
    expect(file.issuerPublicKey).toMatch(/^[0-9a-f]{130}$/);
    expect(file.box).toMatch(/^[0-9a-f]+$/);
    expect(file.box.length).toBeGreaterThan(100);
  });

  it("carries the execution allowlist and restores it intact", () => {
    const agent = agentKeypair();
    const allowedCommands = [
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] },
      { entryId: "e2", bin: "stripe" }
    ];
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB, ENTRY_STRIPE],
      allowedCommands,
      now: NOW
    });

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });

    expect(payload.scope.allowedCommands).toEqual(allowedCommands);
    expect(getMandateEntry(payload, "e1").password).toBe("secret-github");
  });

  it("copies the allowlist instead of keeping the caller's arrays", () => {
    const agent = agentKeypair();
    const allowedCommands = [
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] }
    ];
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      allowedCommands,
      now: NOW
    });

    // Mutating the caller's rule after the fact cannot change the sealed box.
    allowedCommands[0].bin = "curl";
    allowedCommands[0].argvPrefix?.push("--evil");

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });
    expect(payload.scope.allowedCommands).toEqual([
      { entryId: "e1", bin: "gh", argvPrefix: ["api"] }
    ]);
  });

  it("keeps payloads issued without an allowlist readable (additive field)", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      now: NOW
    });

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });
    expect(payload.scope).toEqual({ entries: ["e1"] });
    expect(payload.scope.allowedCommands).toBeUndefined();
  });

  it("carries the optional URL-prefix domain allowlist and restores it intact", () => {
    const agent = agentKeypair();
    const allowedCommands = [
      {
        entryId: "e1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.github.com"]
      }
    ];
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      allowedCommands,
      now: NOW
    });

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });
    expect(payload.scope.allowedCommands).toEqual(allowedCommands);
    // Absent on a rule that does not carry it (backwards compatible).
    expect(payload.scope.allowedCommands?.[0].allowedUrlPrefixes).toEqual([
      "https://api.github.com"
    ]);
  });

  it("copies the URL-prefix allowlist instead of keeping the caller's array", () => {
    const agent = agentKeypair();
    const allowedCommands = [
      {
        entryId: "e1",
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: ["https://api.stripe.com"]
      }
    ];
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      allowedCommands,
      now: NOW
    });

    allowedCommands[0].allowedUrlPrefixes.push("https://evil.example.com");

    const payload = openAgentMandate(file, agent.privateKey, { now: NOW });
    expect(payload.scope.allowedCommands?.[0].allowedUrlPrefixes).toEqual([
      "https://api.stripe.com"
    ]);
  });

  it("refuses an unknown-shaped URL-prefix allowlist", () => {
    const agent = agentKeypair();
    const file = issueAgentMandate(agent.publicKeyHex, {
      agent: "coder",
      entries: [ENTRY_GITHUB],
      allowedCommands: [
        {
          entryId: "e1",
          bin: "vaultkeepr-agent-http",
          allowedUrlPrefixes: [123 as unknown as string]
        }
      ],
      now: NOW
    });

    expect(() => openAgentMandate(file, agent.privateKey, { now: NOW })).toThrow(
      /unrecognised content/
    );
  });
});
