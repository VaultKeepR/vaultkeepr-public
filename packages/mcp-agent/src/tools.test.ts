import { describe, expect, it, vi } from "vitest";
import { listMandate, runAllowed } from "./tools.js";
import type { CliResult } from "./runner.js";

function cliResult(partial: Partial<CliResult>): CliResult {
  return {
    exitCode: 0,
    signal: null,
    stdout: "",
    stderr: "",
    truncated: { stdout: false, stderr: false },
    timedOut: false,
    ...partial
  };
}

const LISTING = {
  mandate: {
    agent: "hermes",
    issuedAt: Date.parse("2026-11-28T10:00:00.000Z"),
    expiresAt: Date.parse("2026-12-28T10:00:00.000Z")
  },
  warnings: [],
  entries: [
    {
      id: "c016d2a0-aaaa",
      shortId: "c016d2a0",
      label: "OpenRouter",
      url: "https://openrouter.ai",
      expiresAt: null,
      allowedCommands: [{ bin: "node" }],
      allowedUrlPrefixes: ["https://openrouter.ai"]
    }
  ]
};

describe("listMandate", () => {
  it("calls `list --json` and parses the documented shape", async () => {
    const run = vi.fn(async () => cliResult({ stdout: JSON.stringify(LISTING) }));
    const result = await listMandate(run);
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ args: ["list", "--json"] })
    );
    expect(result.ok).toBe(true);
    expect(result.listing?.entries[0].shortId).toBe("c016d2a0");
    expect(result.listing?.entries[0].allowedCommands[0].bin).toBe("node");
  });

  it("returns the CLI refusal instead of throwing", async () => {
    const run = vi.fn(async () =>
      cliResult({ exitCode: 1, stderr: "error: no agent mandate on this machine" })
    );
    const result = await listMandate(run);
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.error).toContain("no agent mandate");
  });

  it("falls back to raw output when the CLI does not answer JSON", async () => {
    const run = vi.fn(async () => cliResult({ stdout: "Agent mandate \"hermes\"\n" }));
    const result = await listMandate(run);
    expect(result.ok).toBe(true);
    expect(result.raw).toContain("Agent mandate");
  });

  it("never exposes a value field, because the CLI has none to give", async () => {
    const run = vi.fn(async () => cliResult({ stdout: JSON.stringify(LISTING) }));
    const result = await listMandate(run);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("value");
  });
});

describe("runAllowed", () => {
  it("forwards the command after `--` and the entry id", async () => {
    const run = vi.fn(async () => cliResult({ stdout: "ok" }));
    await runAllowed(run, { argv: ["gh", "api", "user"], entryId: "c016d2a0" });
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        args: ["run", "--entry", "c016d2a0", "--", "gh", "api", "user"]
      })
    );
  });

  it("refuses an empty command before spawning anything", async () => {
    const run = vi.fn();
    const result = await runAllowed(run, { argv: [] });
    expect(run).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(2);
  });

  it("propagates the CLI exit code and refusal message", async () => {
    const run = vi.fn(async () =>
      cliResult({ exitCode: 1, stderr: "error: bash is not allowed by this mandate" })
    );
    const result = await runAllowed(run, { argv: ["bash", "-c", "id"] });
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("not allowed");
  });

  it("redacts the values it is given, and says it knows none by default", async () => {
    const run = vi.fn(async () =>
      cliResult({ stdout: "exported TOKEN=sk-live-abcdefgh\n" })
    );
    const known = await runAllowed(run, {
      argv: ["printenv"],
      knownSecrets: ["sk-live-abcdefgh"]
    });
    expect(known.stdout).not.toContain("sk-live-abcdefgh");
    expect(known.redaction.applied).toBe(true);

    const unknown = await runAllowed(run, { argv: ["printenv"] });
    // Documented residual risk: the server cannot know the value, so it stays.
    expect(unknown.stdout).toContain("sk-live-abcdefgh");
    expect(unknown.redaction.applied).toBe(false);
    expect(unknown.redaction.residualRisk).toBe(true);
  });

  it("reports a timeout instead of hanging", async () => {
    const run = vi.fn(async () =>
      cliResult({ exitCode: -1, signal: "SIGKILL", timedOut: true })
    );
    const result = await runAllowed(run, { argv: ["sleep", "10"] });
    expect(result.ok).toBe(false);
    expect(result.timedOut).toBe(true);
    expect(result.signal).toBe("SIGKILL");
  });
});
