# `@vaultkeepr/cli` — `vaultkeepr`

> VaultKeepR — the zero-knowledge password manager, https://vaultkeepr.xyz

**Links** · Product: https://vaultkeepr.xyz · Docs: https://docs.vaultkeepr.xyz · Source: https://github.com/VaultKeepR/vaultkeepr-public

Terminal client for **a human's** VaultKeepR vault: QR pairing, continuous sync
with the other devices, and the everyday commands (`list`, `get`, `add`,
`edit`, `delete`, `status`, `sync`), plus the `agent` dispatcher that hands the
mandate family to `vaultkeepr-agent` / `vaultkeepr-agent-http`.

## Install

```
npm i -g @vaultkeepr/cli
```

From source (development):

```
npm run build --workspace=@vaultkeepr/cli
node packages/cli/dist/cli.js --help     # or link `vaultkeepr` from dist/cli.js
```

## Two binaries, two threat models

| Binary | Who uses it | What it can read |
| --- | --- | --- |
| `vaultkeepr` (this package) | a **human** at a terminal | the **whole vault** |
| `vaultkeepr-agent` (`packages/agent-cli`) | a machine / an LLM agent | only the entries named by a **signed mandate**, one command at a time |

`vaultkeepr` is a full vault client and prints/copies values on demand — that
is its job. `vaultkeepr-agent` never has a value-printing path: values only
reach the environment of a subprocess allowed by the mandate. Do not mix the
two, do not reuse the agent's config directory (`~/.config/vaultkeepr-agent`)
for this CLI, and do not document one as a replacement for the other.

## Threat model

- **The master password and account secret key are never written in clear.**
  The pairing payload carries the master password and, when the phone has one,
  the account secret key. They are stored in the OS credential store (macOS
  Keychain, Windows Credential Manager, Linux Secret Service) and
  `~/.config/vaultkeepr/identity.json` only keeps an opaque reference plus
  non-secret pairing metadata.
- **Headless machines use an explicit encrypted fallback, never clear text.**
  When no OS keychain is available, the secrets are sealed inside
  `identity.json` with Argon2id + XChaCha20-Poly1305 under an identity
  passphrase. On a terminal the CLI prompts for it (twice on creation); for
  non-interactive use set `VK_IDENTITY_PASSPHRASE`. Set
  `VK_IDENTITY_STORAGE=passphrase` to force this mode on any machine, or
  `VK_IDENTITY_STORAGE=os-keychain` to require the OS store. If neither the
  keychain nor a passphrase is available, the command fails explicitly. An
  existing clear `identity.json` (v1) is migrated automatically on first load:
  clear values are removed atomically and vault access is preserved; if the
  protected write fails, the old file stays intact.
- **Config files stay owner-only.** `~/.config/vaultkeepr/` is `700` and its
  files are `600`. A process running as the same OS user can still use the
  unlocked OS keychain or ask for the identity passphrase; the file alone no
  longer grants vault access.
- **The vault is sealed at rest.** `vault.json` holds the entries encrypted
  (XChaCha20-Poly1305 + HMAC commitment, `@vaultkeepr/core`) with the same key
  material that seals the IPFS payload. Losing the config directory means
  re-pairing, not losing the vault: the phone and the remote payload remain.
- **No vault master password is typed in the terminal.** `vaultkeepr pair`
  shows a QR; the phone sends the vault sealed (XChaCha20 + HKDF, P256 ECDH) to
  this session's ephemeral key. The session is one-shot and expires. The
  headless identity passphrase protects local storage only and is independent
  of the vault master password.
- **`vault-summary.json` is the only derived, non-secret projection** written
  next to the sealed vault (on every local save, and by `status`): ids, labels,
  service URLs and edit timestamps, mode `600`. It exists for the scoped
  `vaultkeeper-agent`, which has no business holding the vault key: that CLI
  compares it to a mandate snapshot to warn when an entry diverged. No value,
  note or TOTP secret ever enters it.
- **Values stay local.** `get` copies to the OS clipboard and `--reveal` prints
  — deliberate, human-facing. No value is ever logged, journaled, put in
  `argv`, written to the sync state file, or sent anywhere except as the
  encrypted vault payload. Clipboard writers receive the value on **stdin**
  (`wl-copy`, `xclip`, `xsel`, `pbcopy`, `termux-clipboard-set`).
- **No new endpoint.** Pairing uses the existing `/api/pair`, sync uses the
  existing `/api/vault-cid` pointer, `/api/ipfs/upload` and the IPFS gateway.
  Every request carries a dated owner proof signed now with the account key
  (`VaultKeepR:<address>:<action>:<ms>`, five-minute window) — a read proof
  cannot be replayed as an upload, and the pointer write is bound to its CID.

## Config directory (and the one-time rename migration)

Everything lives in `~/.config/vaultkeepr/` (overridable with `VK_CONFIG_DIR`),
directory `700`, files `600`. `identity.json` (version 2) contains only
metadata plus either an OS keychain reference or an encrypted passphrase blob;
no master password or secret key is readable from any file the CLI writes.

The binary was previously named `vaultkeeper`, writing to `~/.config/vaultkeeper/`.
On startup, when the legacy directory exists and the new one does not, it is
**renamed** (never copied) to `~/.config/vaultkeepr/` and a line is logged on
stderr — an existing live pairing therefore survives the rename. If the rename
fails, the legacy directory keeps being used rather than starting an empty one.

### Identity secret storage

| Environment | Effect |
| --- | --- |
| `VK_IDENTITY_PASSPHRASE` | Unlocks/creates the passphrase-encrypted `identity.json` without a prompt (required non-interactively when no OS keychain is usable). |
| `VK_IDENTITY_STORAGE=passphrase` | Force passphrase-encrypted storage even if a keychain exists. |
| `VK_IDENTITY_STORAGE=os-keychain` | Require the OS keychain; fail if unavailable instead of falling back. |

Default (`auto`) is OS keychain first, passphrase-encrypted file only when the
keychain is unavailable. Passphrases must be at least 8 characters; the file
uses a fresh salt and is written atomically (temp file mode 600 + rename). A
legacy clear `identity.json` is migrated on the first command that loads it: to
the keychain transparently, or with `VK_IDENTITY_PASSPHRASE`/a TTY prompt in
headless mode. If neither is available the command fails and the legacy file is
left untouched so no vault access is lost.

## Pairing

```
vaultkeepr pair                 # --api <url> for a non-default server
```

1. `VaultKeepR → Settings → Pair a terminal` on the phone.
2. Scan the large QR (half-block cells with forced colours, ~54 columns; a
   plain fallback is used when stdout is not a terminal).
3. The CLI waits with a spinner, decrypts the sealed payload, stores the
   identity (OS keychain, or passphrase-encrypted `identity.json` when no
   keychain is available) and the vault, and reports the account (redacted) and
   entry count. Storage mode is checked before the QR is shown, so a headless
   machine without `VK_IDENTITY_PASSPHRASE` fails before the phone is asked to
   send the vault.

The mobile screen still has to exist for this flow; scanner side is unchanged
from the existing `vk-pair://` protocol.

## Continuous sync (peer, not pull-on-demand)

Every command reconciles once before acting: read the pointer, fetch the
payload if it changed, open it, merge, then run the command. `add` publishes
immediately. For a long session, keep a peer running:

```
vaultkeepr sync                 # loop, 15 s
vaultkeepr sync --interval 5    # every 5 s
vaultkeepr sync --once          # one reconciliation
```

Design, verified against the shipped clients (2026-11-27):

- **Wire format.** The IPFS payload is `{ciphertext, nonce, salt, commitment,
  version, updatedAt}` sealed with `Argon2id(payloadKeyMaterial, salt)`, where
  `payloadKeyMaterial` is the account secret key when there is one, the master
  password otherwise — the same rule as `deriveSyncPayloadKey` in
  `apps/extension/background-src/vault-sync.js` and `ipfsSync.ts` on mobile.
  Published payloads are `serializeVault(vault)`; the extension, iOS and
  Android keep reading them unchanged.
- **Merge.** `threeWayMerge(base, local, remote)` from `@vaultkeepr/core`,
  with the last published state as base — the extension's model
  (`vaultKeeperMergeBase_*`). Distinct entries survive every direction; an
  edit made locally after the base is kept when the remote did not touch it.
- **CRDT payloads are read.** A payload produced by a CRDT writer is opened
  with `@vaultkeepr/sync` (`detectPayloadFormat` → `importBinary` →
  `purgeTombstones` → `toVault`), exactly like mobile. The CLI does **not**
  publish CRDT binaries: no shipped client writes them, and the extension
  would republish a legacy payload on its next upload, so publishing CRDT
  here would only add a format churn without buying conflict quality.
- **Pointer.** `GET /api/vault-cid?wallet&signature&message` to read,
  `POST /api/vault-cid {walletAddress,cid,signature,message}` to write with
  `VaultKeepR CID Update:<cid>:<ms>`. Legacy (owner EOA) namespace only:
  keyed/Smart-Account pointer migration is behind `KEYED_MIGRATION_ENABLED =
  false` in `packages/smart-account`, so nothing else can be targeted today.

`vaultkeepr status` shows the account, pairing date, vault counts per kind,
last resolve/publish, the local and remote CID (redacted), and the last error.

## Commands

```
vaultkeepr list [--kind api|login|card|identity|note|seed|passkey] [--json] [--offline]
vaultkeepr get <entry> [--reveal] [--json] [--offline] [--write <path>]
vaultkeepr add --kind <kind> [--title <t>] [--url <u>] [--username <u>] [--note <n>] [--offline]
vaultkeepr edit <entry> [--title <t>] [--url <u>] [--username <u>] [--note <n>] [--offline]
vaultkeepr delete <entry> [--yes] [--offline]
vaultkeepr agent init|list|run|http|mandate [...]
vaultkeepr status [--json] [--offline]
vaultkeepr sync [--interval <s>] [--once]
vaultkeepr completions bash|zsh
```

- `list` never prints a value. `--kind` filters on the entry group/type; the
  `api` kind is the dedicated "API key" item (one value, optional service URL,
  optional note — no username/password pair), ready for the phone-side kind.
- `get` matches an exact ID, an ID prefix, or a label/username/URL substring;
  an ambiguous query is an error, never a silent pick. Default action: copy.
  `--reveal` prints the value, `--json` prints the full entry.
  `--write <path>` writes ONLY the value to `<path>` (created mode `600`, an
  existing file is overwritten and re-chmod'ed to `600`). No newline is added:
  the file contains exactly the stored value. The value never goes through
  `argv` or a shell — it is read from the vault in-process and written
  directly — and the confirmation names the path only, never the value.
  `--write` cannot be combined with `--reveal` or `--json`.

### Three safe ways to use a secret (never display it)

1. **Clipboard, zero display** — the default:

   ```
   vaultkeepr get <ID>
   ```

2. **Secret to a file** (mode `600`), then compose the config line yourself:

   ```
   vaultkeepr get <ID> --write ~/.npmrc-line
   printf '//registry.npmjs.org/:_authToken=%s\n' "$(cat ~/.npmrc-line)" >> ~/.npmrc
   rm ~/.npmrc-line
   ```

3. **Pipe into a tool that consumes stdin**:

   ```
   vaultkeepr get <ID> --reveal | some-tool --token-stdin
   ```

   **WARNING:** never pipe `--reveal` to a terminal (`echo`, `cat`, `less`):
   the value would be displayed. Only pipe into a tool or a file that reads
   stdin.

**Pitfall:** `npm config set <key> -` does **not** read stdin — it writes the
literal `-` into the npm config. For config-file secrets, use `--write` (the
safe alternative) instead of a `-` placeholder.
- `add` is an interactive form (`ask` masks secret fields on a TTY). Secret
  fields are only ever read from the prompt: no `--password`, no `--value`.
  `passkey` entries are refused — they are created on the phone/extension.
- `edit` runs the same per-kind form, pre-filled from the current entry:
  Enter keeps the current value, a lone `-` clears an optional field. A secret
  field is never echoed, not even truncated: the prompt only says `kept`.
  The entry keeps its id and kind (`api` stays `api`), `modifiedAt` is bumped
  and the result is published like `add`.
- `delete` shows label, kind and id in its confirmation (never the value),
  removes the entry and publishes a **tombstone** (`entryTombstones[id]`) so the
  deletion propagates on the next merge instead of resurrecting the entry.
  `--yes` skips the prompt for scripted use. Resolving `<entry>` is shared with
  `get`: exact id, id prefix, or label/username/URL substring, ambiguity is an
  error.
- `agent` is the single entry point of the agent family: `init|list|run` are
  delegated verbatim to `vaultkeepr-agent`, `http` to `vaultkeepr-agent-http`
  (`VK_AGENT_BIN` / `VK_AGENT_HTTP_BIN` override the path). Models stay
  separated: this CLI is the human client, the agent binaries are the
  mandate-scoped machine clients.
- `agent mandate --entry <id|label> [--entry …] --bin <name> [--ttl-days N]
  [--prefixes <url,…>]` asks the phone for a mandate: it creates the pair
  session and attaches the **request** (entries, binary, domains, lifetime) to
  it, then delegates the QR/wait loop to `vaultkeepr-agent mandate`. On the
  phone, the scanned session pre-fills the emission screen; Justin reviews and
  confirms, and **the phone signs** — the terminal never seals a mandate.
  Default domains come from each entry's service URL origin, the same default
  the mobile screen applies; `--prefixes` overrides them for every entry and
  warns when an entry URL falls outside them. Old phone builds ignore the
  additive field and keep the manual flow.
- Exit codes: `0` success, `1` runtime error (network, vault, clipboard),
  `2` usage. `--help` on every command.

`--offline` skips the network pass and works on the sealed local vault.

## Interactive session (bare `vaultkeepr`)

On a TTY, `vaultkeepr` with no command opens the session: the banner, then a
menu (`List entries`, `Copy a value`, `Add an entry`, `Status`, `Sync once`,
`Pair this terminal`, `Mandate an agent`, `Agent mandates`, `Quit`).

- An action runs the **same** command function as the flag form and then the
  menu is shown again, separated by a blank line. Only `Quit` or `Ctrl-C`
  leaves: the session exits `0`.
- `Ctrl-C` at any prompt leaves cleanly — no stack trace, no failed `add`.
- A failure inside an action is reported and the session stays open. The agent
  entries also name the delegated binary's exit code when it is non-zero.
- `Mandate an agent` is a shell over `agent mandate`: multiselect on the
  delegatable entries (`api` first, passkeys excluded), preset, then binary,
  domains and lifetime pre-filled (preset + entry service URL origin, 30 days).
  It prints the QR that carries the **request** and waits; the phone stays the
  only signer and neither entry ever displays a value.
- `Agent mandates` is a read-only view: it delegates to `vaultkeepr-agent list`
  (entries in scope, allowed commands/domains, expiry, staleness warnings).
- A command given as an argument, a piped stdin or a `--json` invocation stays
  single-shot exactly as before: the loop is TTY-menu-only.

## Security checks enforced in this package

- A grep gate for value leaks: no `console.log`/`console.error` outside
  `bin.ts`, and no call site prints `entry.password` except `get --reveal` /
  `get --json` and the clipboard write.
- Secrets never in `argv`: `add` prompts for them, `copyToClipboard` passes them
  on stdin.
- Identity secrets are never in clear in a file: `identity.json` carries an OS
  keychain reference or an Argon2id + XChaCha20-Poly1305 blob; legacy v1 clear
  files migrate atomically and are covered by migration/failure tests.
- The sync state file (`sync-state.json`) carries timestamps, CIDs and error
  messages only — never a value, never a decrypted entry.

## What is NOT live-tested here

No paired phone or production account was available on the build box, so:

- The **real** pair relay, upload, pointer and gateway acceptance of these
  requests is **not** exercised. The wire shapes are the ones the extension and
  mobile clients already send (read from their source), and the end-to-end
  test (`src/__tests__/e2e.test.ts`) runs the full CLI against a **local mock**
  of that API: `POST /api/pair` + status polling, `GET/POST /api/vault-cid`,
  `POST /api/ipfs/upload` and a `/ipfs/<cid>` gateway. The mock rejects bad
  proof formats, a missing signature and `pointerWrite !== false`.
- Real signature **verification** (viem `verifyMessage` on the server) is not
  reproduced: the mock checks the dated format and the presence of the
  signature.
- Passkey-only accounts (no secret key in the pairing payload) are refused at
  pairing: there is no terminal-side passkey unlock.
- Real macOS Keychain and Windows Credential Manager flows are not exercised by
  the test suite (the keychain adapter is faked in tests; Linux Secret Service
  can be smoke-tested on a desktop session). Headless passphrase creation,
  unlock, migration and failure paths are covered by tests.
- The QR is rendered and structurally tested; scanning it with the phone is a
  manual step.
- No file lock between two `vaultkeepr sync` daemons on the same machine:
  run one per config directory.