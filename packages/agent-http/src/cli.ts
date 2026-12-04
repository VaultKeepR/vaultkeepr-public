import { main as agentCliMain } from "@vaultkeepr/agent-cli";
import { runHttpCommand } from "./http";

export const USAGE = `vaultkeepr-agent-http — HTTP broker for the VaultKeepR agent mandate

Usage:
  vaultkeepr-agent-http <entryId> [--header <name>] [--prefix <string>] -- <METHOD> <URL> [body]

      Sends an HTTP request by forging a header from the value injected by
      "vaultkeepr-agent run" into VK_AGENT_<ENTRY>. The value never travels
      through the arguments nor any output: only the API response body is
      written to stdout.

      Run it through a mandate that allows this binary:
        vaultkeepr-agent run -- vaultkeepr-agent-http <entryId> -- GET https://api.example.com/v1/me

  vaultkeepr-agent-http init [...]      delegated to vaultkeepr-agent (mandate
  vaultkeepr-agent-http list [...]      commands, unchanged format)
  vaultkeepr-agent-http mandate [...]   delegated too (pre-filled request)

Options:
  --header <name>    Forged header (default: authorization).
  --prefix <string>  Literal prefix before the value (default: "Bearer" for the
                     authorization header, empty otherwise). "--prefix=" for an
                     empty prefix.
  -h, --help         This help.

The request is only sent over https, or http to the loopback (127.0.0.0/8, ::1,
localhost). The access journal receives the entry, the method and the URL
(origin + path) — never a value.
`;

export async function main(argv: string[]): Promise<number> {
  const command = argv[0];

  if (!command || command === "-h" || command === "--help" || command === "help") {
    process.stdout.write(USAGE);
    return command ? 0 : 1;
  }

  // No separate mandate store here: `init` and `list` are the CLI's, unchanged.
  if (command === "init" || command === "list" || command === "mandate") {
    return await agentCliMain(argv);
  }

  return await runHttpCommand({ argv });
}
