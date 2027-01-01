# @vaultkeepr/agent-cli

> VaultKeepR — the zero-knowledge password manager, https://vaultkeepr.xyz

**Links** · Product: https://vaultkeepr.xyz · Docs: https://docs.vaultkeepr.xyz · Source: https://github.com/VaultKeepR/vaultkeepr-public

VaultKeepR agent-mandate CLI. It receives a mandate issued by the phone and
makes the values it authorizes available to one command, **in that command's
environment only**.

Binary: `vaultkeepr-agent`.

## Install

```
npm i -g @vaultkeepr/agent-cli
```

Build from source and tests: see [Verification](#verification).

## Threat model (why there is no `get`)

1. The adversary is a contaminated prompt (web page, file, tool output) that
   orders the agent to exfiltrate a secret.
2. The calling model sees everything the CLI prints, every `argv` it builds and
   every `stdout`/`stderr` of the subprocesses: a displayed value is a lost
   value.
3. Therefore **no subcommand ever prints a value**, not even for debugging;
   there is no cleartext read path.
4. A value never travels as an argument (visible in `ps`, logs, history): it
   enters a subprocess through its **environment**, and only when the mandate
   authorizes it there.
5. The local log never contains a value: only the command and the names of the
   injected variables.

## Commands

```
vaultkeepr-agent init [--ttl-days N] [--api <url>]
vaultkeepr-agent mandate --request-file <path> [--api <url>]
vaultkeepr-agent run [--entry <entryId|prefix>] -- <cmd> [args...]
vaultkeepr-agent list [--json]
```

- `init` generates a P256 keypair, creates a pair session (`POST /api/pair`,
  `mode: "receive"`), prints the `vk-pair://<sessionId>/<publicKey>` URI and a
  terminal QR, then waits for the mandate. On receipt it verifies that the key
  really opens the mandate (and that it has not expired) before writing
  anything.
- `mandate` is the terminal-driven variant (option A): the vault client
  (`vaultkeepr agent mandate`) writes the request (entries, binary, domains,
  lifetime) into `--request-file`; this binary reads it back, validates it with
  `parseAgentMandateRequest` and adds it to the body of `POST /api/pair`
  (`request`, an additive field). The phone pre-fills its emission screen;
  **the phone signs it**. No mandate is sealed on the terminal side, and an
  absent request leaves the manual flow unchanged.
- `run` is **the only mode that uses a value**: it opens the mandate, checks
  that the command is allowlisted for at least one entry in scope, then runs
  the command with one environment variable per authorized entry. It fails
  closed (non-zero exit, message without any value) if the binary is not
  allowlisted, if the arguments do not carry the required `argvPrefix`, or if
  `--entry` designates an in-scope entry that has no rule for this command.
- `--entry` accepts the full identifier **or an unambiguous prefix** (same
  shape as `get` on the human client, e.g. `c016d2a0`). A label/value pair
  outside the scope (e.g. `--entry openrouter`) is refused with **exit 3** and
  a message listing the in-scope entries and their prefix: no label is
  resolved here, the agent never reads the vault (threat model unchanged).
  Exit 1 remains the mandate's decision (entry in scope but not authorized for
  this command).
- `list` prints the copyable short prefix (`SHORT`), the identifiers, names,
  expirations, allowed commands and allowed domains (URL prefixes). Never a
  value; a mandate issued before prefixes existed shows "no restriction".

### `list` in detail

```
$ vaultkeepr-agent list
Agent mandate "hermes"
Expires on 2026-12-28T10:00:00.000Z (in 29 days).
2 entries in scope:
SHORT     ID          NAME        EXPIRES  ALLOWED COMMANDS       ALLOWED DOMAINS
c016d2a0  c016d2a0-…  OpenRouter  -        vaultkeepr-agent-http  https://openrouter.ai
4b71ef93  4b71ef93-…  GitHub      -        vaultkeepr-agent-http  https://api.github.com
```

`--json` exposes the same fields: `shortId` (the short identifier printed by
`list`), `allowedCommands[].allowedUrlPrefixes` (per rule) and
`allowedUrlPrefixes` (the entry-level union, `[]` when the mandate imposes no
domain).

### Staleness and divergence warnings

A mandate is a **sealed snapshot**: an entry edited after issuance stays
invisible to the agent until it is re-issued. `list` and `run` therefore
compare the mandate snapshot locally with the synced vault and print
non-blocking warnings (stdout for `list`, stderr for `run`):

```
⚠ entry "OpenRouter" modified on 27/11 03:11 since the mandate was issued (26/11 22:04) — re-issue from the phone.
⚠ entry "OpenRouter": the URL changed since the mandate was issued (mandate: … ; vault: …) — re-issue from the phone.
⚠ entry "OpenRouter" is absent from the synced vault (deleted?) — the mandate still seals it — re-issue from the phone.
⚠ the mandate expires on 03/12 09:00 (3 days left) — re-issue from the phone.
```

- **No value** ever appears: only label, id, timestamps and service URL (all
  already public in `list`).
- **No network**: the comparison reads `vault-summary.json`, the non-secret
  projection (id / label / URL / `modifiedAt`) that `vaultkeeper` writes next
  to its sealed vault on every local save (`vaultkeeper status` refreshes it).
  A machine that was never paired reports no divergence.
- The expiry threshold is **7 days** (`MANDATE_EXPIRY_WARNING_DAYS`).
- `list --json` adds a `warnings` array (`kind`, `entryId`, `label`, `at`,
  `message`).

### `run` in detail

```
# every entry allowlisted for `gh`, prefix `api`
vaultkeepr-agent run gh api user

# a single entry
vaultkeepr-agent run --entry entry-github gh api user

# everything after `--` is passed through as-is (including options)
vaultkeepr-agent run -- gh api user --jq .login
```

The variable name is derived from the entry identifier: `entry-github` →
`VK_AGENT_ENTRY_GITHUB`. `VK_AGENT_*` variables inherited from the caller are
removed from the subprocess environment before injection, so a stale or forged
variable cannot pass itself off as an injected value. The subprocess
`stdout`/`stderr` is inherited: the CLI neither reads nor reprints it.

The allowlist comes from the mandate (`scope.allowedCommands`): `{ entryId,
bin, argvPrefix? }`. The binary is compared by resolved path (PATH then
`realpath`), so `gh`, `/usr/bin/gh` and `/bin/gh` all designate the same file.
An entry whose rule is out of scope (`scope.entries`) is ignored: the
allowlist can never widen a mandate.

**Binary identity is pinned.** Path matching alone would accept a different
binary substituted on `PATH` or swapped at the resolved path. Before the first
`run`, record each allowlisted binary explicitly:

```
vaultkeepr-agent pin /usr/bin/gh
# pinned /usr/bin/gh
# SHA-256: <64 hex chars>
```

`pin` resolves the argument (PATH lookup then `realpath`), hashes the file
content with SHA-256 and stores the result in `bin-pins.json` (mode 600) in
the agent config directory. `run` resolves the command once and matches the
mandate allowlist. Immediately before spawning — after building the child
environment and journaling the attempt in the access log, with no `await`
between the check and the spawn — it requires a pin for that exact canonical
path whose digest equals the file content read at that point; an unpinned
binary or a changed digest is refused with an explicit error, no process is
spawned and no value is injected. Existing mandates keep working after the upgrade once their binaries
are pinned; this fail-closed first-use behaviour is intentional. Re-run `pin`
after a legitimate binary upgrade (it reports the previous digest). A residual
TOCTOU window remains between the final content check and `exec` for an
attacker who can already write to the verified binary path; the check stops
PATH substitution and at-rest replacement, not a privileged local race. Pins
are local to the machine and never enter the mandate, the access log or any
output other than the `pin` command itself.

A rule may carry `allowedUrlPrefixes` (a list of origins) for the HTTP broker:
`run` passes it to the subprocess in `VK_AGENT_URLALLOW_<ENTRY>` (JSON value),
alongside the value, under the same `VK_AGENT_` prefix stripped from the
caller's environment before injection. The broker
(`@vaultkeepr/agent-http`) enforces it. The CLI reads nothing else from that
list.

Refusing an interpreter (`bash`, `sh`, `python`, `node`, `ruby`, `perl`,
`hermes`…) is a rule **on the emission side**, not in the CLI: the CLI only
enforces the mandate's allowlist. The shared predicate lives in
`@vaultkeepr/core` (`isInterpreterBin` / `assertAllowedAgentBin`) and the
phone refuses to issue a mandate whose target binary is an interpreter.

## Local files

`~/.config/vaultkeepr-agent/` (overridable with `VK_AGENT_CONFIG_DIR`, used by
the tests), directory mode `700`.

Migration: the binary used to be called `vaultkeeper-agent` and wrote into
`~/.config/vaultkeeper-agent/`. On startup, if the old directory exists and
the new one does not, it is **renamed** (never copied) to
`~/.config/vaultkeepr-agent/`, with one line on stderr: a live mandate is
therefore preserved. If the rename fails, the old directory keeps being used
rather than creating an empty one.

| File | Content | Mode |
|---|---|---|
| `mandate.json` | received `AgentMandateFile` (version, kind, issuerPublicKey, box) | `600` |
| `agent-key.json` | agent P256 private key (`privateKeyHex`) | `600` |
| `access.log` | JSONL execution log: `{"ts": <ms>, "cmd": ["<bin>", …], "envKeys": ["VK_AGENT_<ID>"]}` | `600` |
| `bin-pins.json` | pinned binary identities: `{"version":1,"pins":{"<canonical path>":{"sha256":"<hex>"}}}` | `600` |

The "agent key on the box's disk" risk is accepted and documented: compromising
the box exposes only the mandate's entries, not the vault.

## Transport contract (for P3, phone side)

The endpoints are the ones from `apps/web`, unchanged:

1. `POST /api/pair` `{ publicKeyHex, deviceName, mode: "receive", request? }` → `{ sessionId, expiresAt }`
2. The phone scans `vk-pair://<sessionId>/<publicKeyHex>`.
3. `GET /api/pair/<sessionId>/status` returns, once the mandate has been
   deposited: `{ completed: true, sourcePublicKeyHex, encryptedPayload }`.

`request` (optional, additive) is the mandate request issued by the terminal:
the relay validates it (`parseAgentMandateRequest`) and returns it in
`GET /api/pair/<sessionId>` under `request`; an older client ignores it and
follows the manual flow. No value, no key in that field.

`encryptedPayload` carries the mandate in one of the two accepted forms:

1. the JSON of the `AgentMandateFile` (recommended form: the `box` is already
   sealed to the agent's key, the relay sees no cleartext);
2. the same JSON encrypted with `encryptForPair(..., derivePairSecret(...))`,
   the convention of the other pair clients.

`sourcePublicKeyHex` may be the mandate's `issuerPublicKey` (130 hex
characters, required by the `POST /api/pair/[id]` route).

The TTL (`--ttl-days`) exists in no field of the pair flow: it is decided by
the phone. `init` accepts the option, ignores it and reports it on stderr.

## Security

- No cryptographic primitive is reimplemented: everything comes from
  `@vaultkeepr/core` (`generatePairKeypair`, `derivePairSecret`,
  `decryptFromPair`, `openAgentMandate`).
- No secret is logged or printed: `access.log` contains only the timestamp,
  the command and the names of the injected variables.
- No network call in the tests: the transport is injected and the executed
  commands are local fixtures.

### Residual risks (summarized, not "100% safe")

- **An allowed binary tricked by its arguments**: the allowlist blocks a
  non-approved binary, but an allowed command can be hijacked by malicious
  arguments (for example a `gh api` call to an attacker-controlled host, or an
  option that writes the environment to disk). `argvPrefix` reduces the
  surface, it does not remove it.
- The allowed subprocess sees the value in its environment: if it prints it, it
  appears in its `stdout`. That is the behavior of the binary chosen by the
  owner, not a leak of the CLI.
- The agent key lives on disk (`600`): compromising the box = the mandate's
  entries are exposed (accepted decision).
- No just-in-time approval per execution (requires FCM/APNs, phase P4): a
  valid mandate stays usable until it expires or is rotated.

## Verification

```
cd packages/agent-cli
npm run build        # tsup (esm + dts)
npx tsc --noEmit
npx vitest run --testTimeout 120000
```
