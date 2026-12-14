# @vaultkeepr/mcp-agent

> VaultKeepR: the zero-knowledge password manager, https://vaultkeepr.xyz

**Links** · Product: https://vaultkeepr.xyz · Docs: https://docs.vaultkeepr.xyz · npm: https://www.npmjs.com/package/@vaultkeepr/mcp-agent · Source: https://github.com/VaultKeepR/vaultkeepr-public

MCP (Model Context Protocol) server for **VaultKeepR agent mandates**. It gives
an MCP client two tools: read the mandate scope, and run an allowlisted command
with the values the mandate authorizes.

It is a wrapper. It does not implement cryptography and it does not decide what
is allowed: it runs the `vaultkeepr-agent` CLI
([@vaultkeepr/agent-cli](https://www.npmjs.com/package/@vaultkeepr/agent-cli),
binary `vaultkeepr-agent`), which owns the mandate, the allowlist and the
environment injection.

## Install

```bash
npm i -g @vaultkeepr/agent-cli @vaultkeepr/mcp-agent
```

Both packages are published on npm. The server binary is `vaultkeepr-mcp`.
It needs the CLI on `PATH`, or `VK_AGENT_CLI_BIN` pointing at it.

Pair the machine first, with the phone or the browser extension:

```bash
vaultkeepr-agent init
```

## Tools

| Tool | What it does | Returns |
|---|---|---|
| `vaultkeepr_mandate_list` | reads the mandate on this machine (`vaultkeepr-agent list --json`) | entries (id, short id, label, URL, expiry), allowed commands and domains per entry, expiry/drift warnings |
| `vaultkeepr_command_run` | runs `vaultkeepr-agent run [--entry <id>] -- <command>` | exit code, signal, timeout flag, truncated stdout/stderr |

**There are two tools, and no other.** No tool returns a secret value, and
there is no `get` tool: the CLI has no value-reading subcommand, on purpose.

## Configuration

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or
`%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "vaultkeepr": {
      "command": "vaultkeepr-mcp"
    }
  }
}
```

### Claude Code

```bash
claude mcp add vaultkeepr -- vaultkeepr-mcp
```

### Codex

`~/.codex/config.toml`:

```toml
[mcp_servers.vaultkeepr]
command = "vaultkeepr-mcp"
```

### Hermes

Any MCP client that speaks stdio works: declare a server whose command is
`vaultkeepr-mcp`, with no arguments and no environment of its own. Server-side
configuration stays in the CLI (`~/.config/vaultkeepr-agent/`, mode `700`).

If `vaultkeepr-mcp` is not on the client's `PATH`, use an absolute command and
set `VK_AGENT_CLI_BIN` to the absolute path of the `vaultkeepr-agent` binary.

### Docker

The repository root carries a `Dockerfile` that installs the published
packages and starts the server on stdio:

```bash
docker build -t vaultkeepr-mcp .
docker run --rm -i vaultkeepr-mcp
```

The image needs no secret and no paired machine to start: `tools/list` answers
immediately. Tool calls then report the CLI's own error until a mandate exists.
To let the container reach a mandate paired on the host, mount the directory as
the `node` user and optionally point `VK_AGENT_CLI_BIN` at the binary:

```bash
docker run --rm -i \
  -v "$HOME/.config/vaultkeepr-agent:/home/node/.config/vaultkeepr-agent:ro" \
  vaultkeepr-mcp
```

`VK_AGENT_CLI_BIN` is optional: `vaultkeepr-agent` is on the image's `PATH`.

## Security model

The properties below are enforced where they can be, and stated where they
cannot.

- **No value in the MCP result.** The server never decrypts the mandate and
  never reads `mandate.json` itself: it spawns the CLI and returns what the CLI
  prints, which never includes a value.
- **The value does not enter this process.** The server delegates to the CLI
  binary as a child process rather than importing its functions. Importing
  `runCommand` would build the child environment in the server's own memory;
  spawning keeps the value out of it.
- **No widening.** The server has no way to change the mandate or the
  allowlist. It returns the CLI exit code unchanged (`0` ok, `1` refused by the
  mandate, `3` entry outside the scope, `2` usage).
- **Bounded output.** Each stream is capped (8000 characters by default, with a
  truncation marker) and the whole call has a wall-clock limit (120 s by
  default).
- **Timeout does not hang.** On timeout the child is killed and the result is
  returned even if the command left grandchildren holding the pipes.

### Residual risks

These are not covered, and no wording here should suggest otherwise.

1. **A printed value leaks.** An allowed program receives the value in its
   environment. If it prints it, the text appears in stdout/stderr and therefore
   in the MCP result. The server cannot redact it, because it does not know the
   value: that is the same reason it cannot read a value at all. `redactValues`
   exists and is applied, but the server calls it with an empty list in
   production. Act accordingly: allow only programs you trust with the value,
   and prefer a mandate scoped to one entry.
2. **A compromised machine.** The agent key and the mandate live on disk
   (`~/.config/vaultkeepr-agent/`, mode `600`). Anyone with that machine can run
   the same commands through the CLI.
3. **No per-run approval.** A valid mandate stays usable until it expires or is
   replaced. This server cannot add an approval step the CLI does not have.
4. **`argvPrefix` narrows, it does not remove.** An allowed binary can still be
   steered by its other arguments.

## Development

```bash
cd packages/mcp-agent
npm run build        # tsup (esm + dts)
npx tsc --noEmit
npx vitest run
```

Tests: tool bodies (`tools.test.ts`), redaction (`redact.test.ts`), the MCP
surface over an in-memory transport including the "no value-reading tool"
assertion (`server.test.ts`), and an end-to-end run against
`src/__fixtures__/mock-cli.mjs`, a fixture that reproduces the CLI's observable
contract (list JSON shape, allowlist refusals, exit codes, environment-only
injection) without cryptography (`e2e.test.ts`).

### Unverified

- The Claude Desktop, Claude Code, Codex and Hermes snippets above were written
  from each product's documented MCP configuration shape; **none of them was
  executed as part of this release**. The stdio server itself is covered by the
  tests.
- No run was made against a real phone-issued mandate from this package; the
  E2E uses the mock CLI.
