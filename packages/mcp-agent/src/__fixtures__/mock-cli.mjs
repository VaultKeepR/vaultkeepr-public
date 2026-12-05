#!/usr/bin/env node
/**
 * Mock `vaultkeepr-agent` for the MCP E2E test.
 *
 * It reproduces the observable contract of the real CLI on the paths the MCP
 * server uses, without any cryptography:
 *   list --json   -> the documented JSON shape, no value;
 *   run ...       -> allowlist refusal (exit 1), scope refusal (exit 3), or
 *                    execution with VK_AGENT_<ID> injected into the child env.
 *
 * VK_MOCK_SCENARIO selects the outcome:
 *   ok (default), no-mandate, expired
 * VK_MOCK_SECRET is the value injected in `ok` runs.
 */
import { spawn } from "node:child_process";

const scenario = process.env.VK_MOCK_SCENARIO ?? "ok";
const secret = process.env.VK_MOCK_SECRET ?? "sk-mock-value-1234567890";

const ENTRIES = [
  {
    id: "c016d2a0-aaaa-4bbb-8ccc-dddddddddddd",
    shortId: "c016d2a0",
    label: "OpenRouter",
    url: "https://openrouter.ai",
    expiresAt: null,
    allowedCommands: [{ bin: "node" }, { bin: "printenv" }],
    allowedUrlPrefixes: ["https://openrouter.ai"]
  },
  {
    id: "4b71ef93-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    shortId: "4b71ef93",
    label: "GitHub",
    url: "https://api.github.com",
    expiresAt: null,
    allowedCommands: [{ bin: "gh", argvPrefix: ["api"] }],
    allowedUrlPrefixes: ["https://api.github.com"]
  }
];

const args = process.argv.slice(2);

/**
 * The real CLI matches a rule against the resolved path (PATH then realpath).
 * The fixture keeps that shape by comparing the basename, which is enough for
 * the observable contract tested here and is documented as a simplification.
 */
function binMatches(ruleBin, argv0) {
  const basename = argv0.split(/[\\/]/).pop();
  return ruleBin === argv0 || ruleBin === basename;
}

function fail(code, message) {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

if (scenario === "no-mandate") {
  fail(1, "error: no agent mandate on this machine (run init first)");
}
if (scenario === "expired") {
  fail(1, "error: the mandate expired on 2026-11-01T00:00:00.000Z");
}

if (args[0] === "list") {
  const payload = {
    mandate: {
      agent: "hermes",
      issuedAt: Date.parse("2026-11-28T10:00:00.000Z"),
      expiresAt: Date.parse("2026-12-28T10:00:00.000Z")
    },
    warnings: [],
    entries: ENTRIES
  };
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  process.exit(0);
}

if (args[0] === "run") {
  // Parse the same surface as the CLI: --entry <id> then -- <cmd...>
  let entryId;
  let cmd = [];
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--") {
      cmd = args.slice(i + 1);
      break;
    }
    if (args[i] === "--entry") {
      entryId = args[i + 1];
      i++;
      continue;
    }
    fail(2, `error: unexpected argument ${args[i]}`);
  }
  if (cmd.length === 0) fail(2, "error: run expects a command to execute");

  const bin = cmd[0];
  const allowed = ENTRIES.filter((entry) =>
    entry.allowedCommands.some((rule) => binMatches(rule.bin, bin))
  );
  if (allowed.length === 0) {
    fail(1, `error: ${bin} is not allowed by this mandate`);
  }
  if (entryId) {
    const inScope = ENTRIES.some(
      (entry) => entry.id === entryId || entry.shortId === entryId
    );
    if (!inScope) {
      fail(3, `error: ${entryId} is not in the mandate scope`);
    }
    const forEntry = allowed.filter(
      (entry) => entry.id === entryId || entry.shortId === entryId
    );
    if (forEntry.length === 0) {
      fail(1, `error: no rule for ${bin} on entry ${entryId}`);
    }
  }

  const env = { ...process.env };
  for (const [index, entry] of allowed.entries()) {
    const key = `VK_AGENT_${entry.label.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
    env[key] = secret;
    if (index === 0) env.VK_MOCK_INJECTED_KEY = key;
  }
  const child = spawn(cmd[0], cmd.slice(1), { env, stdio: "inherit" });
  child.on("close", (code) => process.exit(code ?? 0));
  child.on("error", (error) => fail(127, `error: ${error.message}`));
  // keep the process alive until the child ends
} else if (args[0] === "init" || args[0] === "mandate") {
  process.stdout.write("vk-pair://mock/AAAA\n");
  process.exit(0);
} else {
  fail(2, `error: unknown command ${args[0]}`);
}
