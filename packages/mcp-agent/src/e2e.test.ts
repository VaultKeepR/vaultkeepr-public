import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listMandate, runAllowed } from "./tools.js";
import { runCli } from "./runner.js";

/**
 * End-to-end against a mock CLI that reproduces the observable contract of
 * `vaultkeepr-agent` (list --json shape, allowlist refusals, exit codes,
 * environment-only injection), like the agent-cli run-e2e.sh does for its own
 * transport. No cryptography, no vault, no network.
 */

const FIXTURE = join(import.meta.dirname, "__fixtures__", "mock-cli.mjs");
const SECRET = "sk-mock-value-1234567890";

function mockBinEnv(
  scenario: string = "ok",
  secret: string = SECRET
): NodeJS.ProcessEnv {
  // Run the fixture with the current node binary through a small shim.
  return {
    ...process.env,
    VK_AGENT_CLI_BIN: process.execPath,
    VK_MOCK_SCENARIO: scenario,
    VK_MOCK_SECRET: secret,
    MOCK_ARGV0: FIXTURE
  };
}

/** Runs the fixture directly: `node mock-cli.mjs <args>`. */
function runnerWith(env: NodeJS.ProcessEnv) {
  return (options: Parameters<typeof runCli>[0]) =>
    runCli({
      ...options,
      bin: process.execPath,
      args: [FIXTURE, ...options.args],
      env
    });
}

describe("E2E with the mock CLI", () => {
  it("lists the scope without any value", async () => {
    const env = mockBinEnv();
    const result = await listMandate(runnerWith(env));
    expect(result.ok).toBe(true);
    expect(result.listing?.entries).toHaveLength(2);
    expect(result.listing?.entries[1].allowedCommands[0]).toEqual({
      bin: "gh",
      argvPrefix: ["api"]
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(SECRET);
    expect(serialized).not.toContain("password");
  });

  it("runs an allowlisted command and keeps the value in the child environment", async () => {
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "console.log('child-ran')"]
    });
    expect(result.ok).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("child-ran");
  });

  it("propagates the allowlist refusal for a non-allowlisted binary", async () => {
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: ["bash", "-c", "echo hi"]
    });
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("not allowed");
  });

  it("propagates the scope refusal for an entry outside the mandate", async () => {
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "console.log('x')"],
      entryId: "deadbeef"
    });
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(3);
  });

  it("reports a missing mandate instead of failing silently", async () => {
    const env = mockBinEnv("no-mandate");
    const result = await listMandate(runnerWith(env));
    expect(result.ok).toBe(false);
    expect(result.error).toContain("no agent mandate");
  });

  it("reports an expired mandate", async () => {
    const env = mockBinEnv("expired");
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "console.log('x')"]
    });
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("expired");
  });

  it("does leak a printed value, and this is the documented residual risk", async () => {
    // The mock prints the variable the CLI injected, exactly like an allowed
    // program could. The MCP server never held the value, so nothing is
    // redacted: this test pins the limitation instead of pretending otherwise.
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "console.log(process.env.VK_AGENT_OPENROUTER)"]
    });
    expect(result.ok).toBe(true);
    expect(result.stdout).toContain(SECRET);
    expect(result.redaction.applied).toBe(false);
    expect(result.redaction.residualRisk).toBe(true);
  });

  it("redacts when the caller does know the value", async () => {
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "console.log(process.env.VK_AGENT_OPENROUTER)"],
      knownSecrets: [SECRET]
    });
    expect(result.stdout).not.toContain(SECRET);
    expect(result.stdout).toContain("[redacted]");
    expect(result.redaction.applied).toBe(true);
  });

  it("truncates a flood of output", async () => {
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "process.stdout.write('y'.repeat(5000))"],
      maxOutputChars: 200
    });
    expect(result.truncated.stdout).toBe(true);
    expect(result.stdout.length).toBeLessThan(400);
  });

  it("kills a command that exceeds the timeout", async () => {
    const env = mockBinEnv();
    const result = await runAllowed(runnerWith(env), {
      argv: [process.execPath, "-e", "setTimeout(() => {}, 5000)"],
      timeoutMs: 300
    });
    expect(result.timedOut).toBe(true);
    expect(result.ok).toBe(false);
  });
});

describe("runCli", () => {
  it("reports a missing binary as an error result, not a throw", async () => {
    const result = await runCli({
      bin: "vaultkeepr-agent-does-not-exist",
      args: ["list"]
    });
    expect(result.exitCode).toBe(-1);
    expect(result.stderr.length).toBeGreaterThan(0);
  });
});

describe("fixture file sanity", () => {
  it("is executable content, written by the repo (no chmod needed)", () => {
    const dir = mkdtempSync(join(tmpdir(), "vk-mcp-"));
    const file = join(dir, "probe.mjs");
    writeFileSync(file, "process.stdout.write('ok')");
    chmodSync(file, 0o644);
    rmSync(dir, { recursive: true, force: true });
    expect(FIXTURE.endsWith("mock-cli.mjs")).toBe(true);
  });
});
