import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "./index.js";
import type { ListResult, RunAllowedResult } from "./tools.js";

const LISTING: ListResult = {
  ok: true,
  exitCode: 0,
  listing: {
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
  }
};

function runResult(partial: Partial<RunAllowedResult>): RunAllowedResult {
  return {
    ok: true,
    exitCode: 0,
    signal: null,
    timedOut: false,
    stdout: "",
    stderr: "",
    truncated: { stdout: false, stderr: false },
    redaction: { applied: false, knownValues: 0, residualRisk: true },
    ...partial
  };
}

async function connect(deps: Parameters<typeof buildServer>[0]) {
  const server = buildServer(deps);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport)
  ]);
  return { client, server };
}

describe("MCP server surface", () => {
  it("exposes exactly two tools and no value-reading tool", async () => {
    const { client, server } = await connect({
      list: async () => LISTING,
      run: async () => runResult({})
    });
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name).sort();
    expect(names).toEqual(["vaultkeepr_command_run", "vaultkeepr_mandate_list"]);
    // No tool may read a value: no `get`, no `read`, no `show`.
    for (const tool of tools) {
      expect(tool.name).not.toMatch(/get|read|show|secret|value/i);
    }
    await server.close();
  });

  it("describes the run tool with command, entryId and timeout only", async () => {
    const { client, server } = await connect({
      list: async () => LISTING,
      run: async () => runResult({})
    });
    const { tools } = await client.listTools();
    const run = tools.find((tool) => tool.name === "vaultkeepr_command_run");
    expect(run).toBeDefined();
    const schema = run?.inputSchema as {
      properties?: Record<string, unknown>;
      required?: string[];
    };
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual([
      "command",
      "entryId",
      "timeoutMs"
    ]);
    expect(schema.required).toEqual(["command"]);
    await server.close();
  });

  it("returns the mandate scope through the MCP layer", async () => {
    const { client, server } = await connect({
      list: async () => LISTING,
      run: async () => runResult({})
    });
    const result = await client.callTool({
      name: "vaultkeepr_mandate_list",
      arguments: {}
    });
    const text = JSON.stringify(result.content);
    expect(text).toContain("c016d2a0");
    expect(text).toContain("OpenRouter");
    await server.close();
  });

  it("marks a CLI refusal as an MCP error and keeps the message", async () => {
    const { client, server } = await connect({
      list: async () => ({
        ok: false,
        exitCode: 1,
        error: "error: no agent mandate on this machine"
      }),
      run: async () => runResult({})
    });
    const result = await client.callTool({
      name: "vaultkeepr_mandate_list",
      arguments: {}
    });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain("no agent mandate");
    await server.close();
  });

  it("never returns a secret value from run and states the residual risk", async () => {
    const secret = "sk-live-abcdefghijklmnop";
    const { client, server } = await connect({
      list: async () => LISTING,
      run: async () =>
        runResult({
          ok: false,
          exitCode: 1,
          stderr: "error: bash is not allowed by this mandate"
        })
    });
    const result = await client.callTool({
      name: "vaultkeepr_command_run",
      arguments: { command: ["bash", "-c", "echo $VK_AGENT_OPENROUTER"] }
    });
    const text = JSON.stringify(result.content);
    expect(text).not.toContain(secret);
    expect(text).toContain("residualRisk");
    expect(result.isError).toBe(true);
    await server.close();
  });

  it("truncates and flags large output", async () => {
    const { client, server } = await connect({
      list: async () => LISTING,
      run: async () =>
        runResult({
          stdout: "x".repeat(100),
          truncated: { stdout: true, stderr: false }
        })
    });
    const result = await client.callTool({
      name: "vaultkeepr_command_run",
      arguments: { command: ["node", "-e", "noop"] }
    });
    const payload = JSON.parse(
      (result.content as Array<{ type: string; text: string }>)[0].text
    ) as { truncated: { stdout: boolean } };
    expect(payload.truncated.stdout).toBe(true);
    await server.close();
  });
});
