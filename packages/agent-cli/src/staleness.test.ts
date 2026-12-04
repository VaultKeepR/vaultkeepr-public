import { describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentMandatePayload, AgentVaultSummary } from "@vaultkeepr/core";
import {
  detectMandateFindings,
  formatFindingDate,
  readVaultSummary,
  vaultConfigDir
} from "./staleness";

const DAY_MS = 24 * 60 * 60 * 1000;
const ISSUED_AT = 1_700_000_000_000;
const EXPIRES_AT = ISSUED_AT + 30 * DAY_MS;
/** Value that must never appear in a warning. */
const SECRET = "sk-live-do-not-print";

function mandatePayload(
  overrides: Partial<AgentMandatePayload> = {}
): AgentMandatePayload {
  return {
    version: 1,
    agent: "VaultKeepR agent CLI",
    scope: { entries: ["entry-openrouter"] },
    issuedAt: ISSUED_AT,
    expiresAt: EXPIRES_AT,
    entries: [
      {
        id: "entry-openrouter",
        title: "OpenRouter",
        url: "https://openrouter.ai/api/v1",
        username: "",
        password: SECRET
      }
    ],
    ...overrides
  };
}

function summaryOf(
  entries: AgentVaultSummary["entries"],
  savedAt = ISSUED_AT
): AgentVaultSummary {
  return { version: 1, savedAt, entries };
}

function noSecret(findingMessages: string[]): void {
  for (const message of findingMessages) {
    expect(message).not.toContain(SECRET);
  }
}

describe("detectMandateFindings", () => {
  it("warns when the vault entry was modified after the mandate was issued", () => {
    const modifiedAt = ISSUED_AT + 2 * DAY_MS;
    const findings = detectMandateFindings(
      mandatePayload(),
      summaryOf([
        {
          id: "entry-openrouter",
          label: "OpenRouter",
          url: "https://openrouter.ai/api/v1",
          modifiedAt
        }
      ]),
      ISSUED_AT + 3 * DAY_MS
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe("entry-modified");
    expect(findings[0]?.entryId).toBe("entry-openrouter");
    expect(findings[0]?.label).toBe("OpenRouter");
    expect(findings[0]?.at).toBe(modifiedAt);
    expect(findings[0]?.message).toContain("\"OpenRouter\" modified on");
    expect(findings[0]?.message).toContain("after the mandate was issued");
    expect(findings[0]?.message).toContain("re-issue from the phone");
    noSecret(findings.map((finding) => finding.message));
  });

  it("stays silent when the entry matches the sealed snapshot", () => {
    const findings = detectMandateFindings(
      mandatePayload(),
      summaryOf([
        {
          id: "entry-openrouter",
          label: "OpenRouter",
          url: "https://openrouter.ai/api/v1",
          modifiedAt: ISSUED_AT - DAY_MS
        }
      ]),
      ISSUED_AT + DAY_MS
    );

    expect(findings).toEqual([]);
  });

  it("stays silent when the entry carries no edit timestamp", () => {
    const findings = detectMandateFindings(
      mandatePayload(),
      summaryOf([
        {
          id: "entry-openrouter",
          label: "OpenRouter",
          url: "https://openrouter.ai/api/v1",
          modifiedAt: null
        }
      ]),
      ISSUED_AT + DAY_MS
    );

    expect(findings).toEqual([]);
  });

  it("warns when the entry was deleted from the synced vault", () => {
    const findings = detectMandateFindings(
      mandatePayload(),
      summaryOf([]),
      ISSUED_AT + DAY_MS
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe("entry-removed");
    expect(findings[0]?.message).toContain("absent from the synced vault");
    noSecret(findings.map((finding) => finding.message));
  });

  it("warns when the service URL changed since issuance", () => {
    const findings = detectMandateFindings(
      mandatePayload(),
      summaryOf([
        {
          id: "entry-openrouter",
          label: "OpenRouter",
          url: "https://api.openrouter.ai",
          modifiedAt: ISSUED_AT - DAY_MS
        }
      ]),
      ISSUED_AT + DAY_MS
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe("url-changed");
    expect(findings[0]?.message).toContain("https://api.openrouter.ai");
    expect(findings[0]?.message).toContain("https://openrouter.ai/api/v1");
    noSecret(findings.map((finding) => finding.message));
  });

  it("warns once the mandate is within the expiry window", () => {
    const now = EXPIRES_AT - 3 * DAY_MS;
    const findings = detectMandateFindings(
      mandatePayload(),
      summaryOf([
        {
          id: "entry-openrouter",
          label: "OpenRouter",
          url: "https://openrouter.ai/api/v1",
          modifiedAt: null
        }
      ]),
      now
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe("expiring");
    expect(findings[0]?.at).toBe(EXPIRES_AT);
    expect(findings[0]?.message).toContain("expires on");
    expect(findings[0]?.message).toContain("3 days left");
  });

  it("reports the expiry warning even without a paired vault", () => {
    const findings = detectMandateFindings(
      mandatePayload(),
      null,
      EXPIRES_AT - 10 * DAY_MS
    );

    expect(findings).toEqual([]);

    const late = detectMandateFindings(
      mandatePayload(),
      null,
      EXPIRES_AT - 1 * DAY_MS
    );
    expect(late).toHaveLength(1);
    expect(late[0]?.kind).toBe("expiring");
  });
});

describe("formatFindingDate", () => {
  it("prints day/month and hour:minute in local time", () => {
    const date = new Date(2026, 10, 27, 3, 11);
    expect(formatFindingDate(date.getTime())).toBe("27/11 03:11");
  });
});

describe("vaultConfigDir", () => {
  it("honours VK_CONFIG_DIR, else falls back to ~/.config/vaultkeeper", () => {
    expect(vaultConfigDir({ VK_CONFIG_DIR: "/tmp/vk-test" })).toBe("/tmp/vk-test");
    expect(vaultConfigDir({ VK_CONFIG_DIR: "   " })).toContain(
      join(".config", "vaultkeeper")
    );
  });
});

describe("readVaultSummary", () => {
  it("returns null when the machine holds no summary, and parses a valid one", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vk-agent-summary-"));
    try {
      expect(await readVaultSummary(dir)).toBeNull();

      await writeFile(
        join(dir, "vault-summary.json"),
        JSON.stringify(summaryOf([
          {
            id: "entry-openrouter",
            label: "OpenRouter",
            url: "https://openrouter.ai/api/v1",
            modifiedAt: ISSUED_AT
          }
        ])),
        "utf8"
      );
      const summary = await readVaultSummary(dir);
      expect(summary?.entries).toHaveLength(1);
      expect(summary?.entries[0]?.id).toBe("entry-openrouter");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("returns null on a malformed summary instead of throwing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vk-agent-summary-bad-"));
    try {
      await writeFile(join(dir, "vault-summary.json"), "{not json", "utf8");
      expect(await readVaultSummary(dir)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});