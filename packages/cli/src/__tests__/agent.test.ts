import { chmod, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseAgentMandateRequest, type AgentMandateRequest } from "@vaultkeepr/core";
import { runAgentMandate } from "../commands";
import { runAgentDispatch } from "../agent";
import { saveIdentity } from "../identity";
import { saveLocalVault } from "../vault-store";
import type { VaultEntry } from "@vaultkeepr/core";
import { captureIO, entry, fakeIdentity, fakeTransport, fakeVault, tempPaths } from "./helpers";

const OPENROUTER = "11111111-aaaa";
const STRIPE = "22222222-bbbb";
const LOGIN = "44444444-dddd";

async function preparedVault() {
  const paths = await tempPaths();
  const identity = fakeIdentity();
  await saveIdentity(paths.identityPath, identity);
  const vault = fakeVault([
    Object.assign(
      entry({
        id: OPENROUTER,
        title: "OpenRouter",
        username: "",
        password: "sk-or-v1-secret",
        url: "https://openrouter.ai/api/v1"
      }),
      { type: "api" }
    ),
    Object.assign(
      entry({
        id: STRIPE,
        title: "Stripe API",
        username: "",
        password: "«redacted:sk_live_…»",
        url: "https://api.stripe.com"
      }),
      { type: "api" }
    ),
    // A plain login: delegatable, but not the usual target — the CLI warns.
    entry({
      id: LOGIN,
      title: "Bank login",
      username: "alice",
      password: "«redacted:pw»",
      url: "https://bank.example"
    })
  ]);
  await saveLocalVault(paths.vaultPath, identity, { vault, base: null }, 1);
  return { paths, identity };
}

interface CapturedSpawn {
  candidates: string[];
  argv: string[];
  request: AgentMandateRequest | null;
  requestPath: string;
  requestExisted: boolean;
}

function capturingSpawn(exitCode = 0): { calls: CapturedSpawn[]; spawn: (candidates: string[], argv: string[]) => Promise<number> } {
  const calls: CapturedSpawn[] = [];
  return {
    calls,
    spawn: async (candidates, argv) => {
      const requestPath = argv[argv.indexOf("--request-file") + 1];
      const requestExisted = existsSync(requestPath);
      const raw = requestExisted ? await readFile(requestPath, "utf8") : "";
      calls.push({
        candidates,
        argv,
        requestPath,
        requestExisted,
        request: requestExisted ? parseAgentMandateRequest(JSON.parse(raw)) : null
      });
      return exitCode;
    }
  };
}

describe("agent mandate (option A: the phone signs)", () => {
  it("builds the requested spec from the vault and hands it to the agent binary", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const { calls, spawn } = capturingSpawn(0);
    const code = await runAgentMandate({
      paths,
      io,
      colors: false,
      transport: fakeTransport(),
      offline: true,
      entries: ["OpenRouter", STRIPE.slice(0, 8)],
      bin: "vaultkeeper-agent-http",
      ttlDays: 7,
      spawn
    });

    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].argv[0]).toBe("mandate");
    expect(calls[0].argv).toContain("--api");
    expect(calls[0].argv[calls[0].argv.indexOf("--api") + 1]).toBe("https://app.example.test");
    expect(calls[0].requestExisted).toBe(true);

    // Round-trip: the file is exactly what the phone parses back from the relay.
    expect(calls[0].request).toEqual({
      version: 1,
      kind: "agent-mandate-request",
      createdAt: expect.any(Number),
      ttlDays: 7,
      entries: [
        {
          entryId: OPENROUTER,
          bin: "vaultkeeper-agent-http",
          urlPrefixes: ["https://openrouter.ai"]
        },
        {
          entryId: STRIPE,
          bin: "vaultkeeper-agent-http",
          urlPrefixes: ["https://api.stripe.com"]
        }
      ]
    });

    // Defaults derived from each service URL, like the mobile screen.
    expect(calls[0].request?.entries[0].urlPrefixes).toEqual(["https://openrouter.ai"]);

    // Nothing sensitive in the terminal output, and the temp request is gone.
    const text = io.outText.join("");
    expect(text).toContain("Mandate request");
    expect(text).toContain("2 entry(ies) · 7 day(s)");
    expect(text).not.toContain("sk-or-v1-secret");
    expect(text).not.toContain("sk_live_secret");
    expect(existsSync(calls[0].requestPath)).toBe(false);
  });

  it("applies --prefixes to every entry and warns when a service URL is outside them", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const { calls, spawn } = capturingSpawn(0);
    const code = await runAgentMandate({
      paths,
      io,
      colors: false,
      transport: fakeTransport(),
      offline: true,
      entries: ["OpenRouter", "Stripe API"],
      bin: "vaultkeeper-agent-http",
      prefixes: "https://api.openai.com, https://api.anthropic.com",
      spawn
    });
    expect(code, io.errText.join("")).toBe(0);
    expect(calls[0].request?.entries.map((item) => item.urlPrefixes)).toEqual([
      ["https://api.openai.com", "https://api.anthropic.com"],
      ["https://api.openai.com", "https://api.anthropic.com"]
    ]);
    expect(io.errText.join("")).toContain("outside the requested domains");
  });

  it("warns but proceeds when --entry targets a non-API entry", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const { calls, spawn } = capturingSpawn(0);
    const code = await runAgentMandate({
      paths,
      io,
      colors: false,
      transport: fakeTransport(),
      offline: true,
      entries: ["Bank login"],
      bin: "vaultkeepr-agent-http",
      ttlDays: 30,
      spawn
    });

    expect(code, io.errText.join("")).toBe(0);
    // Still delegatable (power users exist), but the mismatch is stated.
    expect(io.errText.join("")).toContain(
      "Bank login is a login — API entries are the usual delegation target"
    );
    expect(calls[0].request?.entries[0]?.entryId).toBe(LOGIN);
    expect(calls[0].request?.entries[0]?.urlPrefixes).toEqual(["https://bank.example"]);
    expect(io.outText.join("")).toContain("1 entry(ies) · 30 day(s)");
  });

  it("propagates the agent binary exit code (waiting for the phone is the binary's job)", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const { spawn } = capturingSpawn(42);
    const code = await runAgentMandate({
      paths,
      io,
      colors: false,
      transport: fakeTransport(),
      offline: true,
      entries: ["OpenRouter"],
      bin: "gh",
      spawn
    });
    expect(code).toBe(42);
  });

  it("refuses an empty selection, a missing bin, a bad ttl, an ambiguous entry and a duplicate", async () => {
    const { paths } = await preparedVault();
    const { spawn } = capturingSpawn(0);
    const base = {
      paths,
      colors: false,
      transport: fakeTransport(),
      offline: true,
      spawn
    };

    const noEntry = captureIO();
    expect(await runAgentMandate({ ...base, io: noEntry, entries: [], bin: "gh" })).toBe(2);
    expect(noEntry.errText.join("")).toContain("--entry");

    const noBin = captureIO();
    expect(await runAgentMandate({ ...base, io: noBin, entries: ["OpenRouter"], bin: " " })).toBe(2);
    expect(noBin.errText.join("")).toContain("--bin");

    const badTtl = captureIO();
    expect(
      await runAgentMandate({ ...base, io: badTtl, entries: ["OpenRouter"], bin: "gh", ttlDays: 0 })
    ).toBe(2);
    expect(badTtl.errText.join("")).toContain("--ttl-days");

    const ambiguous = captureIO();
    expect(
      await runAgentMandate({ ...base, io: ambiguous, entries: ["e"], bin: "gh" })
    ).toBe(1);
    expect(ambiguous.errText.join("")).toContain("matches 3 entries");

    const duplicate = captureIO();
    expect(
      await runAgentMandate({
        ...base,
        io: duplicate,
        entries: ["OpenRouter", OPENROUTER],
        bin: "gh"
      })
    ).toBe(2);
    expect(duplicate.errText.join("")).toContain("requested twice");
  });

  it("refuses a malformed --prefixes value", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runAgentMandate({
      paths,
      io,
      colors: false,
      transport: fakeTransport(),
      offline: true,
      entries: ["OpenRouter"],
      bin: "gh",
      prefixes: "pas-une-url"
    });
    expect(code).toBe(2);
    expect(io.errText.join("")).toContain("URL invalide");
  });
});

describe("agent dispatcher", () => {
  async function fakeBinary(dir: string, name: string, outFile: string): Promise<string> {
    const path = join(dir, name);
    await writeFile(
      path,
      `#!/bin/sh\nprintf '%s\\n' "$@" > "${outFile}"\nexit 0\n`,
      { mode: 0o755 }
    );
    await chmod(path, 0o755);
    return path;
  }

  it("delegates init/list/run to vaultkeepr-agent and http to vaultkeepr-agent-http", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vk-agent-dispatch-"));
    const agentOut = join(dir, "agent.txt");
    const httpOut = join(dir, "http.txt");
    const agentBin = await fakeBinary(dir, "fake-agent", agentOut);
    const httpBin = await fakeBinary(dir, "fake-http", httpOut);
    const env: NodeJS.ProcessEnv = { VK_AGENT_BIN: agentBin, VK_AGENT_HTTP_BIN: httpBin };
    const io = captureIO();

    expect(await runAgentDispatch({ argv: ["list", "--json"], io, env })).toBe(0);
    expect((await readFile(agentOut, "utf8")).trim().split("\n")).toEqual(["list", "--json"]);

    expect(await runAgentDispatch({ argv: ["run", "--entry", "e1", "--", "gh", "api"], io, env })).toBe(0);
    expect((await readFile(agentOut, "utf8")).trim().split("\n")).toEqual([
      "run",
      "--entry",
      "e1",
      "--",
      "gh",
      "api"
    ]);

    expect(await runAgentDispatch({ argv: ["http", "--", "GET", "https://api.github.com"], io, env })).toBe(0);
    expect((await readFile(httpOut, "utf8")).trim().split("\n")).toEqual([
      "http",
      "--",
      "GET",
      "https://api.github.com"
    ]);
  });

  it("never forwards the human identity passphrase to delegated agent binaries", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vk-agent-dispatch-env-"));
    const outFile = join(dir, "agent-env.txt");
    const agentBin = join(dir, "fake-agent");
    await writeFile(agentBin, `#!/bin/sh\nprintf '%s' "\${VK_IDENTITY_PASSPHRASE-unset}" > "${outFile}"\n`, {
      mode: 0o755
    });
    await chmod(agentBin, 0o755);
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      VK_AGENT_BIN: agentBin,
      VK_IDENTITY_PASSPHRASE: "must-not-be-forwarded"
    };
    expect(await runAgentDispatch({ argv: ["list"], io: captureIO(), env })).toBe(0);
    expect(await readFile(outFile, "utf8")).toBe("unset");
  });

  it("refuses mandate (the vault client owns it) and an unknown subcommand", async () => {
    const io = captureIO();
    expect(await runAgentDispatch({ argv: ["mandate", "--entry", "e1"], io })).toBe(2);
    expect(io.errText.join("")).toContain("vault client");

    const unknown = captureIO();
    expect(await runAgentDispatch({ argv: ["nope"], io: unknown })).toBe(2);
    expect(unknown.errText.join("")).toContain("unknown agent subcommand");
  });

  it("prints the agent family help when asked", async () => {
    const io = captureIO();
    expect(await runAgentDispatch({ argv: ["--help"], io })).toBe(0);
    const text = io.outText.join("");
    for (const subcommand of ["init", "list", "run", "http", "mandate"]) {
      expect(text).toContain(subcommand);
    }
  });
});