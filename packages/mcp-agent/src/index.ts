import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runCli } from "./runner.js";
import { listMandate, runAllowed, type ListResult, type RunAllowedResult } from "./tools.js";

/**
 * VaultKeepR MCP server for agent mandates.
 *
 * Hard limits, by design:
 * - no tool returns a secret value; there is no `get` tool and there never was
 *   one in the CLI either (it was removed on purpose);
 * - the server never decrypts a mandate, so it cannot know the values it
 *   injects. An allowed program that prints its environment therefore leaks
 *   through this output. `run` says so in `redaction.residualRisk`;
 * - the server never widens a mandate or an allowlist: it delegates to the
 *   `vaultkeepr-agent` CLI and returns its exit code unchanged.
 */

export const SERVER_NAME = "vaultkeepr-agent";
export const SERVER_VERSION = "0.1.0";

const RESIDUAL_RISK_NOTE =
  "Values are injected by the vaultkeepr-agent CLI into the command environment only. " +
  "This server never sees them, so it cannot redact them: if the allowed program prints a " +
  "secret, that text appears in stdout/stderr below (truncated). Allow only programs you " +
  "trust with the value.";

function jsonText(value: unknown): { type: "text"; text: string } {
  return { type: "text", text: JSON.stringify(value, null, 2) };
}

export function buildServer(
  deps: {
    list?: () => Promise<ListResult>;
    run?: (input: {
      argv: string[];
      entryId?: string;
      timeoutMs?: number;
    }) => Promise<RunAllowedResult>;
  } = {}
): McpServer {
  const listImpl = deps.list ?? (() => listMandate(runCli));
  const runImpl =
    deps.run ??
    ((input) =>
      runAllowed(runCli, {
        argv: input.argv,
        entryId: input.entryId,
        timeoutMs: input.timeoutMs
      }));

  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "Use vaultkeepr_mandate_list to see which entries the current agent mandate covers, " +
        "then vaultkeepr_command_run to run an allowlisted command. No tool returns a secret " +
        "value; there is no way to read a value, by design."
    }
  );

  server.registerTool(
    "vaultkeepr_mandate_list",
    {
      title: "List the agent mandate scope",
      description:
        "Reads the mandate stored on this machine and returns its entries (id, short id, label, " +
        "URL, expiry), the allowed commands and domains per entry, and the CLI warnings about " +
        "expiry or drift. Never returns a secret value.",
      inputSchema: {}
    },
    async () => {
      const result = await listImpl();
      if (!result.ok) {
        return {
          isError: true,
          content: [
            jsonText({
              ok: false,
              exitCode: result.exitCode,
              error: result.error ?? "vaultkeepr-agent list failed"
            })
          ]
        };
      }
      return { content: [jsonText(result.listing ?? { raw: result.raw })] };
    }
  );

  server.registerTool(
    "vaultkeepr_command_run",
    {
      title: "Run an allowlisted command",
      description:
        "Runs a command through vaultkeepr-agent, which checks it against the mandate allowlist " +
        "and injects the authorized values into the command environment only. Returns the exit " +
        "code and truncated stdout/stderr. Refuses what the CLI refuses (non-allowlisted binary, " +
        "missing argv prefix, entry outside the scope, expired mandate).",
      inputSchema: {
        command: z
          .array(z.string())
          .min(1)
          .describe("Command and arguments, for example [\"gh\", \"api\", \"user\"]."),
        entryId: z
          .string()
          .min(1)
          .optional()
          .describe("Full entry id or unambiguous prefix, for example c016d2a0."),
        timeoutMs: z
          .number()
          .int()
          .positive()
          .max(600_000)
          .optional()
          .describe("Wall-clock limit in milliseconds (default 120000).")
      }
    },
    async ({ command, entryId, timeoutMs }) => {
      const result = await runImpl({ argv: command, entryId, timeoutMs });
      return {
        isError: !result.ok,
        content: [
          jsonText({
            ok: result.ok,
            exitCode: result.exitCode,
            signal: result.signal,
            timedOut: result.timedOut,
            stdout: result.stdout,
            stderr: result.stderr,
            truncated: result.truncated,
            redaction: result.redaction,
            note: RESIDUAL_RISK_NOTE
          })
        ]
      };
    }
  );

  return server;
}

export async function startServer(): Promise<void> {
  const server = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

export { REDACTED, redactValues } from "./redact.js";
export { runCli, resolveCliBin, DEFAULT_CLI_BIN, CLI_BIN_ENV } from "./runner.js";
export type { CliResult, RunCliOptions } from "./runner.js";
export { listMandate, runAllowed } from "./tools.js";
export type { ListResult, MandateListing, RunAllowedResult } from "./tools.js";
