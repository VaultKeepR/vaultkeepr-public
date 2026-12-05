# @vaultkeepr/agent-http

> VaultKeepR — the zero-knowledge password manager, https://vaultkeepr.xyz

**Links** · Product: https://vaultkeepr.xyz · Docs: https://docs.vaultkeepr.xyz · Source: https://github.com/VaultKeepR/vaultkeepr-public

VaultKeepR agent-mandate HTTP broker. It completes the chain: the mandate
signed by the phone authorizes a vault entry for one specific binary;
`vaultkeepr-agent run` injects the value into `VK_AGENT_<ENTRY>` of the
subprocess; that binary reads the variable, **forges an HTTP header** and sends
the request. The agent only sees the API response, never the value.

Binary: `vaultkeepr-agent-http`.

## Install

```
npm i -g @vaultkeepr/agent-http
```

Build from source and tests: see [Verification](#verification).

## Threat model (why there is no read path)

1. The adversary is a contaminated prompt (web page, file, tool output) that
   orders the agent to call an API with an exfiltration secret.
2. The calling model sees everything the binary prints, every `argv` it builds
   and every `stdout`/`stderr` of the subprocesses: a displayed value is a lost
   value.
3. Therefore **no output ever carries the value**, not even for debugging:
   there is no cleartext read path. The only use of a value is the outgoing
   request header.
4. A value never travels as an argument (visible in `ps`, logs, history): it
   enters the subprocess through its **environment**, set by
   `vaultkeepr-agent run`, and only when the mandate authorizes it there.
5. The access log never contains a value: only the entry, the method and the
   URL (origin + path). Never a header.

The broker does not re-read the mandate: the presence of `VK_AGENT_<ENTRY>` is
the proof that the command was launched by a mandate authorizing this binary
(the CLI strips every inherited `VK_AGENT_*` variable from the caller before
injecting). A direct call of the binary without a mandate finds no value and
refuses.

## Usage

```
vaultkeepr-agent-http <entryId> [--header <name>] [--prefix <string>] -- <METHOD> <URL> [body]
```

To be run **through a mandate** that authorizes this binary for that entry:

```
# Stripe (Authorization: Bearer ***
vaultkeepr-agent run -- vaultkeepr-agent-http entry-stripe -- GET https://api.stripe.com/v1/balance

# OpenAI (Authorization: Bearer ***
vaultkeepr-agent run -- vaultkeepr-agent-http entry-openai -- POST https://api.openai.com/v1/chat/completions '{"model":"gpt-4o-mini","messages":[]}'

# API-specific header (no prefix)
vaultkeepr-agent run -- vaultkeepr-agent-http entry-myapi --header x-api-key --prefix= -- GET https://api.example.com/v1/me
```

- `init` and `list` are **delegated to `vaultkeepr-agent`**, format unchanged:
  there is only one mandate store (`~/.config/vaultkeepr-agent/`).

### Forged header

- `--header <name>`: the header to forge (default: `authorization`).
- `--prefix <string>`: literal prefix before the value. Default: `Bearer ` for
  the `authorization` header, empty otherwise. `--prefix=` for an empty
  prefix.
- The body, when supplied, is sent with `Content-Type: application/json`.
- Accepted methods: GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS.

Output: the response body on **stdout**, the status line
(`HTTP <code> <method> <url>`) on **stderr**. Exit code: `0` on a 2xx
response, `1` on a refusal or a network failure, `2` on a usage error.

### Allowlist (mandate side)

The mandate rule names this binary: `{ entryId, bin: "vaultkeepr-agent-http",
argvPrefix? }`. `argvPrefix` can lock the entry and the method, for example
`["entry-stripe", "--", "GET"]`: the mandate then only authorizes `GET` calls
on Stripe. The binary is compared by resolved path (PATH then `realpath`).

The rule may also carry `allowedUrlPrefixes`: a list of absolute origins
(optionally with a path), for example `["https://api.github.com",
"https://api.stripe.com/v1"]`. When present, the broker **refuses, before
sending anything**, any URL whose origin differs or whose path does not start
with one of the prefixes (path boundary respected: `/v1` does not cover
`/v1x`). An unreadable prefix is ignored, never widened; an empty, unreadable
or malformed list fails the request (fail closed). Absent = current behavior
(no restriction), so mandates issued before this field remain valid.

The `vaultkeepr-agent run` CLI injects this list into the subprocess via
`VK_AGENT_URLALLOW_<ENTRY>` (JSON), alongside the value: like every
`VK_AGENT_*` variable, it is removed from the caller's environment before
injection, so a forged list cannot survive.

## Network policy

The value only goes out over **https**, or over **http to the loopback**
(`127.0.0.0/8`, `::1`, `localhost`) for a local test server. Any other
cleartext URL is refused (the value must never cross the network in clear).

## Log

The broker appends one JSONL line to the same file as the CLI (`access.log`,
mode 600):

```json
{"ts":1700000000000,"kind":"http","entryId":"entry-stripe","method":"GET","url":"https://api.stripe.com/v1/balance"}
```

The query (`?…`, `#…`) is stripped before writing: it can carry parameters. An
impossible log write **fails the request** (fail closed): no trace, no send.

A refusal by the domain list is logged before giving up, with a `refused` flag:

```json
{"ts":1700000000000,"kind":"http","entryId":"entry-stripe","method":"GET","url":"https://evil.example.com/v1/me","refused":true}
```

## Local files

No dedicated file: the broker reuses the CLI's `~/.config/vaultkeepr-agent/`
(overridable with `VK_AGENT_CONFIG_DIR`). The binary resolves its sibling
`@vaultkeepr/agent-cli` from `node_modules` at runtime.

## Security

- No cryptographic primitive is reimplemented: the types and the entry-naming
  utility come from `@vaultkeepr/core` and `@vaultkeepr/agent-cli`.
- No path prints the value (grep-verified): only the response body and status
  come out.
- No arbitrary header imposed by the caller: only the forged header (and
  `Content-Type` for a body) is set, never a header supplied as an argument.

### Residual risks (summarized)

- The API response is rendered as-is to the agent: if the API returns the value
  (an error message echoing it), that is the API's behavior, not a leak of the
  broker.
- No custom `--content-type` (JSON body only): an API expecting
  `application/x-www-form-urlencoded` (Stripe form) is not covered yet.
- The body is passed as an argument: visible in `ps` if it is sensitive. The
  **value**, on the other hand, is never there.
- No just-in-time approval per request (phase P4): a valid mandate remains
  usable until it expires.

## Verification

```
cd packages/agent-http
npm run build        # tsup (esm + dts)
npx tsc --noEmit
npx vitest run
```

The end-to-end test sets up a mandate, runs `vaultkeepr-agent run` (a real
process) against the binary, and verifies that a local HTTP server did receive
the forged header, without any output or log line containing the value.
