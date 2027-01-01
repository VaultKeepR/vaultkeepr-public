import { chmod, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AgentMandateRequest } from "@vaultkeepr/core";
import { parseAgentMandateRequest } from "@vaultkeepr/core";
import {
  commandMenu,
  CUSTOM_PREFIXES,
  MENU_ACTIONS,
  OTHER_BINARY,
  PRESET_PREFIXES_PREFIX,
  TOGGLE_ALL_ENTRIES,
  TOGGLE_API_ENTRIES
} from "../cli";
import {
  saveIdentity,
  type IdentityKeychain,
  type IdentityStoreOptions
} from "../identity";
import { saveLocalVault } from "../vault-store";
import {
  plainPrompter,
  PromptCancelledError,
  type PromptChoice,
  type Prompter
} from "../prompts";
import { captureIO, entry, fakeIdentity, fakeVault, tempPaths } from "./helpers";

/** The menu's commands write through `defaultIO` → capture process.stdout. */
function captureStreams() {
  const out: string[] = [];
  const originalOut = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    out.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  return {
    text: () => out.join(""),
    restore: () => {
      process.stdout.write = originalOut;
    }
  };
}

const OPENROUTER = "11111111-aaaa";
const STRIPE = "22222222-bbbb";
const PASSKEY = "33333333-cccc";
const LOGIN = "44444444-dddd";

class MemoryKeychain implements IdentityKeychain {
  readonly secrets = new Map<string, string>();

  async probe(): Promise<void> {}
  async get(account: string): Promise<string | null> {
    return this.secrets.get(account) ?? null;
  }
  async set(account: string, secret: string): Promise<void> {
    this.secrets.set(account, secret);
  }
  async delete(account: string): Promise<boolean> {
    return this.secrets.delete(account);
  }
}

async function preparedVault() {
  const paths = await tempPaths();
  // Port 1 refuses instantly: the sync probe fails fast, no DNS, no network.
  const identity = fakeIdentity({ apiBase: "http://127.0.0.1:1" });
  // In-memory keychain: exercises protected v2 storage without touching the
  // real OS keychain or paying an Argon2id unlock on every menu action.
  const identityStorage: IdentityStoreOptions = {
    keychain: new MemoryKeychain(),
    storage: "os-keychain",
    env: {}
  };
  await saveIdentity(paths.identityPath, identity, identityStorage);
  const vault = fakeVault([
    Object.assign(
      entry({
        id: OPENROUTER,
        title: "OpenRouter",
        username: "",
        password: "«redacted:sk-…»",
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
    Object.assign(
      entry({ id: PASSKEY, title: "GitHub passkey", username: "alice", password: "" }),
      { type: "passkey" }
    ),
    // A plain login: hidden from the default (API) list, reachable through the
    // "Show all entry types" toggle — exactly like the phone.
    entry({
      id: LOGIN,
      title: "Bank login",
      username: "alice",
      password: "«redacted:pw»",
      url: "https://bank.example"
    })
  ]);
  await saveLocalVault(paths.vaultPath, identity, { vault, base: null }, 1);
  // The real environment plus the temp config dir: the fake agent binary is
  // spawned with this env, so it still needs PATH.
  return {
    paths,
    env: { ...process.env, VK_CONFIG_DIR: paths.dir } as NodeJS.ProcessEnv,
    identity: identityStorage
  };
}

interface RecordedPrompt<T extends string> {
  message: string;
  choices?: PromptChoice<T>[];
  defaultValue?: string;
  placeholder?: string;
  initialValue?: T;
  initialValues?: T[];
}

interface Script {
  selects?: (string | null)[];
  texts?: (string | null)[];
  multis?: (string[] | null)[];
  confirms?: boolean[];
}

interface ScriptedPrompter extends Prompter {
  selectOptions: RecordedPrompt<string>[];
  selectMessages: string[];
  textOptions: RecordedPrompt<string>[];
  multiselectOptions: RecordedPrompt<string>[];
  confirmOptions: { message: string; initialValue?: boolean }[];
  outroMessages: string[];
}

/**
 * Deterministic prompter: each call consumes the next scripted answer, so a
 * test states the whole session as a list (menu → action → menu → quit).
 *
 * A `null` in `texts` is an Esc/Ctrl-C at a text prompt: clack rejects with
 * {@link PromptCancelledError}, the scripted prompter does the same.
 */
function scriptedPrompter(script: Script = {}): ScriptedPrompter {
  const selects = [...(script.selects ?? [])];
  const texts = [...(script.texts ?? [])];
  const multis = [...(script.multis ?? [])];
  const confirms = [...(script.confirms ?? [])];
  const record: ScriptedPrompter = {
    interactive: true,
    selectOptions: [],
    selectMessages: [],
    textOptions: [],
    multiselectOptions: [],
    confirmOptions: [],
    outroMessages: [],
    intro: () => {},
    outro: (message) => record.outroMessages.push(message),
    async text(options) {
      const answer = texts.length > 0 ? (texts.shift() as string | null) : "";
      record.textOptions.push({
        message: options.message,
        defaultValue: options.defaultValue,
        placeholder: options.placeholder
      });
      if (answer === null) throw new PromptCancelledError();
      return answer;
    },
    async secret() {
      throw new Error("the menu never asks for a secret");
    },
    async confirm({ message, initialValue }) {
      record.confirmOptions.push({ message, initialValue });
      // No scripted answer: the prompt's own default (an unanswered prompt
      // keeps its default, never an implicit yes).
      return confirms.length > 0 ? (confirms.shift() as boolean) : initialValue === true;
    },
    async select<T extends string>(options: {
      message: string;
      choices: PromptChoice<T>[];
      initialValue?: T;
    }): Promise<T | null> {
      record.selectOptions.push({
        message: options.message,
        choices: options.choices,
        initialValue: options.initialValue
      });
      record.selectMessages.push(options.message);
      record.selectMessages.push(options.choices.map((choice) => choice.value).join(","));
      return (selects.length > 0 ? selects.shift() : null) as T | null;
    },
    async multiselect<T extends string>(options: {
      message: string;
      choices: PromptChoice<T>[];
      initialValues?: T[];
      required?: boolean;
    }): Promise<T[] | null> {
      record.multiselectOptions.push({
        message: options.message,
        choices: options.choices,
        initialValues: options.initialValues as string[] | undefined
      });
      return (multis.length > 0 ? multis.shift() : null) as T[] | null;
    },
    spinner: () => ({ start: () => {}, stop: () => {}, error: () => {} }),
    info: () => {},
    success: () => {},
    warn: () => {},
    error: () => {}
  };
  return record;
}

describe("interactive session loop", () => {
  it("returns to the menu after an action instead of exiting", async () => {
    const io = captureIO();
    const prompter = scriptedPrompter({ selects: ["list", "status", "quit"] });
    const actions: string[] = [];
    const code = await commandMenu({}, {
      io,
      prompter,
      runAction: async (action) => {
        actions.push(action);
        io.out(`ran ${action}\n`);
        return 0;
      }
    });

    expect(code).toBe(0);
    expect(actions).toEqual(["list", "status"]);
    // The menu was shown again after each action, then quit.
    const menuPrompts = prompter.selectMessages.filter((line) =>
      line.startsWith("What do you want to do?")
    );
    expect(menuPrompts).toHaveLength(3);
    // Banner once, blank-line separator after each action.
    expect(io.outText.join("").match(/\n\nran list\n\n/g)).toBeTruthy();
    expect(prompter.outroMessages).toEqual(["Nothing done."]);
  });

  it("quits cleanly (exit 0) on Ctrl-C at the menu", async () => {
    const io = captureIO();
    const prompter = scriptedPrompter({ selects: [null] });
    expect(await commandMenu({}, { io, prompter, runAction: async () => 0 })).toBe(0);
    expect(prompter.outroMessages).toEqual(["Nothing done."]);
  });

  it("quits cleanly (exit 0) on Ctrl-C inside an action, without a trace", async () => {
    const io = captureIO();
    const prompter = scriptedPrompter({ selects: ["add"] });
    const code = await commandMenu({}, {
      io,
      prompter,
      runAction: async () => {
        throw new PromptCancelledError();
      }
    });

    expect(code).toBe(0);
    expect(prompter.outroMessages).toEqual(["Cancelled."]);
    expect(io.errText.join("")).toBe("");
    // The menu asked once and left: a cancellation is a quit, not a retry.
    expect(prompter.selectMessages.filter((line) => line.startsWith("What do you want"))).toHaveLength(1);
  });

  it("surfaces a failing action, then returns to the menu", async () => {
    const io = captureIO();
    const prompter = scriptedPrompter({ selects: ["sync", "quit"] });
    const code = await commandMenu({}, {
      io,
      prompter,
      runAction: async (action) => {
        if (action === "sync") throw new Error("network down");
        return 0;
      }
    });

    expect(code).toBe(0);
    expect(io.errText.join("")).toContain("network down");
    expect(prompter.selectMessages.filter((line) => line.startsWith("What do you want"))).toHaveLength(2);
  });

  it("renders the agent entries after Pair and before Quit", () => {
    const values = MENU_ACTIONS.map((action) => action.value);
    const pairAt = values.indexOf("pair");
    const mandateAt = values.indexOf("agent-mandate");
    const listAt = values.indexOf("agent-list");
    const quitAt = values.indexOf("quit");

    expect(pairAt).toBeGreaterThan(-1);
    expect(mandateAt).toBe(pairAt + 1);
    expect(listAt).toBe(pairAt + 2);
    expect(quitAt).toBe(listAt + 1);
    expect(MENU_ACTIONS.find((action) => action.value === "agent-mandate")?.label).toBe(
      "Mandate an agent"
    );
    expect(MENU_ACTIONS.find((action) => action.value === "agent-list")?.label).toBe(
      "Agent mandates"
    );
  });

  it("runs the real list command, then shows the menu again", async () => {
    const { env, identity } = await preparedVault();
    const io = captureIO();
    const prompter = scriptedPrompter({ selects: ["list", "quit"] });
    const streams = captureStreams();

    let code: number;
    try {
      code = await commandMenu(env, { io, prompter, identity });
    } finally {
      streams.restore();
    }

    expect(code).toBe(0);
    expect(streams.text()).toContain("OpenRouter");
    expect(streams.text()).toContain("Stripe API");
    expect(prompter.selectMessages.filter((line) => line.startsWith("What do you want"))).toHaveLength(2);
  });
});

describe("agent entries in the menu", () => {
  /** A fake `vaultkeepr-agent` that records the request file the CLI wrote. */
  async function fakeAgent() {
    const outFile = join(await mkdtemp(join(tmpdir(), "vk-menu-agent-")), "request.json");
    const binDir = await mkdtemp(join(tmpdir(), "vk-menu-bin-"));
    const bin = join(binDir, "vaultkeepr-agent");
    await writeFile(
      bin,
      [
        "#!/usr/bin/env node",
        "const fs = require('node:fs');",
        "const argv = process.argv.slice(2);",
        "const i = argv.indexOf('--request-file');",
        "fs.writeFileSync(process.env.FAKE_AGENT_OUT, fs.readFileSync(argv[i + 1]));",
        "fs.writeFileSync(process.env.FAKE_AGENT_ARGS, JSON.stringify(argv));",
        "process.exit(0);",
        ""
      ].join("\n")
    );
    await chmod(bin, 0o755);
    return {
      env: {
        VK_AGENT_BIN: bin,
        FAKE_AGENT_OUT: outFile,
        FAKE_AGENT_ARGS: `${outFile}.args`
      },
      outFile
    };
  }

  /** Runs the whole session with a scripted prompter and captures the request. */
  async function runMandate(script: Script) {
    const { paths, env, identity } = await preparedVault();
    const agent = await fakeAgent();
    const io = captureIO();
    const prompter = scriptedPrompter(script);
    const code = await commandMenu({ ...env, ...agent.env }, { io, prompter, identity });
    const raw = existsSync(agent.outFile) ? await readFile(agent.outFile, "utf8") : null;
    const request =
      raw === null
        ? null
        : (parseAgentMandateRequest(JSON.parse(raw)) as AgentMandateRequest | null);
    return { code, io, prompter, request, paths };
  }

  const binarySelect = (prompter: ScriptedPrompter) =>
    prompter.selectOptions.find((option) => option.message === "Allowed binary");
  const ttlSelect = (prompter: ScriptedPrompter) =>
    prompter.selectOptions.find((option) => option.message === "Lifetime in days");
  const prefixSelect = (prompter: ScriptedPrompter) =>
    prompter.selectOptions.find((option) => option.message === "Allowed URL prefixes");

  it("builds the mandate request from the menu and never prints a value", async () => {
    const { code, io, prompter, request } = await runMandate({
      // menu → entries → preset → binary → prefixes → ttl → menu → quit
      selects: ["agent-mandate", "manual", "vaultkeepr-agent-http", "90", "quit"],
      multis: [[OPENROUTER, STRIPE]],
      texts: [""]
    });

    expect(code).toBe(0);
    // The default list is API keys only, plus the "show all" toggle row.
    const offered = prompter.multiselectOptions[0]?.choices?.map((choice) => choice.value) ?? [];
    expect(offered).toEqual([OPENROUTER, STRIPE, TOGGLE_ALL_ENTRIES]);
    // The binary is a SELECT of the preset binaries, default the HTTP broker.
    expect(binarySelect(prompter)?.choices?.map((choice) => choice.value)).toEqual([
      "vaultkeepr-agent-http",
      OTHER_BINARY
    ]);
    expect(binarySelect(prompter)?.initialValue).toBe("vaultkeepr-agent-http");
    // Two entries, two service URLs: the list is PRINTED above the free-text
    // prompt, one line per entry, and the whole list is the visible default.
    // No prefixes SELECT: a single select cannot express two URLs.
    expect(prefixSelect(prompter)).toBeUndefined();
    const text = io.outText.join("");
    expect(text).toContain("URL prefixes default to each entry's service URL:");
    expect(text).toContain("  OpenRouter → https://openrouter.ai");
    expect(text).toContain("  Stripe API → https://api.stripe.com");
    expect(prompter.textOptions[0]?.message).toContain(
      "empty = each entry's own service URL: https://openrouter.ai,https://api.stripe.com"
    );
    expect(prompter.textOptions[0]?.message).not.toContain("preset suggestion");
    // Placeholder only, no defaultValue: accepting it must NOT send the union
    // of URLs to every entry (that would widen each entry's allow-list).
    expect(prompter.textOptions[0]?.placeholder).toBe(
      "https://openrouter.ai,https://api.stripe.com"
    );
    expect(prompter.textOptions[0]?.defaultValue).toBeUndefined();
    // The lifetime is a SELECT, default 30 days.
    expect(ttlSelect(prompter)?.choices?.map((choice) => choice.label)).toEqual([
      "30 days",
      "90 days",
      "365 days"
    ]);
    expect(ttlSelect(prompter)?.initialValue).toBe("30");
    // The menu stayed open after the mandate.
    expect(prompter.selectMessages.filter((line) => line.startsWith("What do you want"))).toHaveLength(2);

    expect(request).not.toBeNull();
    expect(request?.ttlDays).toBe(90);
    expect(request?.entries).toEqual([
      {
        entryId: OPENROUTER,
        bin: "vaultkeepr-agent-http",
        urlPrefixes: ["https://openrouter.ai"]
      },
      {
        entryId: STRIPE,
        bin: "vaultkeepr-agent-http",
        urlPrefixes: ["https://api.stripe.com"]
      }
    ]);

    // No value ever reaches the terminal; the QR request is the only output.
    expect(text).toContain("Mandate request");
    expect(text).toContain("2 entry(ies) · 90 day(s)");
    expect(text).not.toContain("«redacted:sk-…»");
    expect(text).not.toContain("«redacted:sk_live_…»");
  });

  it("preselects a single entry's service URL in a select, the preset as a row", async () => {
    const { prompter, request } = await runMandate({
      selects: [
        "agent-mandate",
        "ai-apis",
        "vaultkeepr-agent-http",
        "https://openrouter.ai",
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]]
    });

    // The preset's bundled binary is offered, and only it.
    expect(binarySelect(prompter)?.choices?.map((choice) => choice.value)).toEqual([
      "vaultkeepr-agent-http",
      OTHER_BINARY
    ]);
    // One computable default: a SELECT, that URL preselected — not a free-text
    // field whose placeholder can be typed over.
    expect(prefixSelect(prompter)?.initialValue).toBe("https://openrouter.ai");
    expect(prefixSelect(prompter)?.choices).toEqual([
      {
        value: "https://openrouter.ai",
        label: "https://openrouter.ai  (this entry's service URL)",
        hint: "default"
      },
      {
        value: `${PRESET_PREFIXES_PREFIX}https://api.openai.com,https://api.anthropic.com`,
        label: "Use the preset suggestion: https://api.openai.com,https://api.anthropic.com"
      },
      {
        value: CUSTOM_PREFIXES,
        label: "Type custom prefixes…",
        hint: "comma-separated URLs"
      }
    ]);
    // Enter on the preselected row = the entry service URL, no free text asked.
    expect(prompter.textOptions).toHaveLength(0);
    expect(prompter.confirmOptions).toHaveLength(0);
    // The default row leaves the request prefix-free: openrouter.ai comes from
    // the entry itself, so no entry is ever given another entry's domain.
    expect(request?.entries[0]?.urlPrefixes).toEqual(["https://openrouter.ai"]);
  });

  it("applies the preset domains when the preset suggestion row is picked", async () => {
    const { request } = await runMandate({
      selects: [
        "agent-mandate",
        "ai-apis",
        "vaultkeepr-agent-http",
        `${PRESET_PREFIXES_PREFIX}https://api.openai.com,https://api.anthropic.com`,
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]]
    });

    expect(request?.entries[0]?.urlPrefixes).toEqual([
      "https://api.openai.com",
      "https://api.anthropic.com"
    ]);
  });

  it("offers every bundled binary of a multi-command preset, first one by default", async () => {
    const { prompter, request } = await runMandate({
      selects: [
        "agent-mandate",
        "github",
        "gh",
        "https://openrouter.ai",
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]]
    });

    expect(binarySelect(prompter)?.choices?.map((choice) => choice.value)).toEqual([
      "gh",
      "vaultkeepr-agent-http",
      OTHER_BINARY
    ]);
    expect(binarySelect(prompter)?.initialValue).toBe("gh");
    expect(request?.entries[0]?.bin).toBe("gh");
    // The second command carries the GitHub API domain: it is an option, never
    // the typed default.
    expect(prefixSelect(prompter)?.choices?.map((choice) => choice.label)).toContain(
      `Use the preset suggestion: https://api.github.com`
    );
    expect(prefixSelect(prompter)?.initialValue).toBe("https://openrouter.ai");
  });

  it("never applies a typed prefix list over a computed default without a confirm (default N)", async () => {
    const { io, prompter, request } = await runMandate({
      selects: [
        "agent-mandate",
        "manual",
        "vaultkeepr-agent-http",
        CUSTOM_PREFIXES,
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]],
      texts: ["https://api.openrouter.ai"]
    });

    // Free text is only reachable behind the custom row, and it still asks.
    expect(prompter.textOptions[0]?.defaultValue).toBe("https://openrouter.ai");
    expect(prompter.confirmOptions).toEqual([
      {
        message:
          "Overriding this entry's service URL (https://openrouter.ai) with https://api.openrouter.ai — OK?",
        initialValue: false
      }
    ]);
    // Unanswered confirm = N: the wrong hand-typed URL is NOT applied.
    expect(request?.entries[0]?.urlPrefixes).toEqual(["https://openrouter.ai"]);
    expect(io.outText.join("")).toContain("Keeping this entry's service URL: https://openrouter.ai");
  });

  it("applies the typed prefix list only when the override is confirmed", async () => {
    const { request } = await runMandate({
      selects: [
        "agent-mandate",
        "manual",
        "vaultkeepr-agent-http",
        CUSTOM_PREFIXES,
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]],
      texts: ["https://api.openrouter.ai"],
      confirms: [true]
    });

    expect(request?.entries[0]?.urlPrefixes).toEqual(["https://api.openrouter.ai"]);
  });

  it("keeps the computed default when the custom field is submitted empty", async () => {
    const { prompter, request } = await runMandate({
      selects: [
        "agent-mandate",
        "manual",
        "vaultkeepr-agent-http",
        CUSTOM_PREFIXES,
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]],
      texts: [""]
    });

    // Empty Enter accepts the default shown in the custom prompt: nothing to
    // confirm, the entry service URL lands in the request.
    expect(prompter.confirmOptions).toHaveLength(0);
    expect(request?.entries[0]?.urlPrefixes).toEqual(["https://openrouter.ai"]);
  });

  it("asks before a typed multi-entry list replaces the listed defaults", async () => {
    const { io, prompter, request } = await runMandate({
      selects: ["agent-mandate", "manual", "vaultkeepr-agent-http", "30", "quit"],
      multis: [[OPENROUTER, STRIPE]],
      texts: ["https://openrouter.ai,https://api.stripe.com,https://api.openrouter.ai"]
    });

    expect(prompter.confirmOptions[0]?.initialValue).toBe(false);
    expect(prompter.confirmOptions[0]?.message).toBe(
      "Overriding the service URLs (https://openrouter.ai,https://api.stripe.com) with https://openrouter.ai,https://api.stripe.com,https://api.openrouter.ai — OK?"
    );
    // Declined: every entry keeps its own listed service URL.
    expect(request?.entries.map((item) => item.urlPrefixes)).toEqual([
      ["https://openrouter.ai"],
      ["https://api.stripe.com"]
    ]);
    expect(io.outText.join("")).toContain(
      "Keeping the service URLs: https://openrouter.ai,https://api.stripe.com"
    );
  });

  it("does not widen the allow-list when a multi-entry list repeats the shown defaults", async () => {
    const { prompter, request } = await runMandate({
      selects: ["agent-mandate", "manual", "vaultkeepr-agent-http", "30", "quit"],
      multis: [[OPENROUTER, STRIPE]],
      texts: ["https://openrouter.ai,https://api.stripe.com"]
    });

    // Retyping the union is NOT an override: no confirm, and the request keeps
    // one URL per entry instead of giving both entries both prefixes.
    expect(prompter.confirmOptions).toHaveLength(0);
    expect(request?.entries.map((item) => item.urlPrefixes)).toEqual([
      ["https://openrouter.ai"],
      ["https://api.stripe.com"]
    ]);
  });

  it("falls back to a visible free-text prompt for another binary", async () => {
    const { prompter, request } = await runMandate({
      selects: [
        "agent-mandate",
        "manual",
        OTHER_BINARY,
        "https://openrouter.ai",
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]],
      texts: ["my-broker"]
    });

    expect(prompter.textOptions[0]?.message).toBe("Binary name (default: vaultkeepr-agent-http)");
    expect(prompter.textOptions[0]?.defaultValue).toBe("vaultkeepr-agent-http");
    expect(request?.entries[0]?.bin).toBe("my-broker");
  });

  it("lists API entries only, and the toggle row reloads the full non-passkey list", async () => {
    const { prompter, request } = await runMandate({
      selects: ["agent-mandate", "manual", "vaultkeepr-agent-http", "30", "quit"],
      multis: [
        [OPENROUTER, TOGGLE_ALL_ENTRIES],
        [OPENROUTER, LOGIN]
      ],
      texts: [""]
    });

    const first = prompter.multiselectOptions[0]?.choices?.map((choice) => choice.value) ?? [];
    expect(first).toEqual([OPENROUTER, STRIPE, TOGGLE_ALL_ENTRIES]);
    const second = prompter.multiselectOptions[1]?.choices?.map((choice) => choice.value) ?? [];
    expect(second).toEqual([OPENROUTER, STRIPE, LOGIN, TOGGLE_API_ENTRIES]);
    // The API selection survived the reload.
    expect(prompter.multiselectOptions[1]?.initialValues).toEqual([OPENROUTER]);
    // No passkey is ever offered.
    expect(second).not.toContain(PASSKEY);
    expect(request?.entries.map((item) => item.entryId)).toEqual([OPENROUTER, LOGIN]);
  });

  it("cancel at ANY prompt of the form prints Nothing done and returns to the menu", async () => {
    const cases: { label: string; script: Script }[] = [
      { label: "entries", script: { selects: ["agent-mandate", "quit"], multis: [null] } },
      {
        label: "preset",
        script: { selects: ["agent-mandate", null, "quit"], multis: [[OPENROUTER]] }
      },
      {
        label: "binary",
        script: {
          selects: ["agent-mandate", "manual", null, "quit"],
          multis: [[OPENROUTER]]
        }
      },
      {
        label: "prefixes (Esc)",
        script: {
          selects: ["agent-mandate", "manual", "vaultkeepr-agent-http", null, "quit"],
          multis: [[OPENROUTER]]
        }
      },
      {
        label: "custom prefixes (Esc)",
        script: {
          selects: [
            "agent-mandate",
            "manual",
            "vaultkeepr-agent-http",
            CUSTOM_PREFIXES,
            "quit"
          ],
          multis: [[OPENROUTER]],
          texts: [null]
        }
      },
      {
        label: "lifetime",
        script: {
          selects: [
            "agent-mandate",
            "manual",
            "vaultkeepr-agent-http",
            "https://openrouter.ai",
            null,
            "quit"
          ],
          multis: [[OPENROUTER]]
        }
      }
    ];

    for (const { label, script } of cases) {
      const { env, identity } = await preparedVault();
      const io = captureIO();
      const prompter = scriptedPrompter(script);
      const code = await commandMenu(env, { io, prompter, identity });

      expect(code, label).toBe(0);
      expect(io.outText.join(""), label).toContain("Nothing done.");
      // Back on the menu, not out of the session, and no error trace.
      expect(
        prompter.selectMessages.filter((line) => line.startsWith("What do you want")),
        label
      ).toHaveLength(2);
      expect(io.errText.join(""), label).not.toContain("error:");
      expect(io.errText.join(""), label).not.toContain("Error:");
    }
  });

  it("surfaces a missing agent binary as an error and returns to the menu", async () => {
    const { env, identity } = await preparedVault();
    const io = captureIO();
    const prompter = scriptedPrompter({
      selects: [
        "agent-mandate",
        "manual",
        "vaultkeepr-agent-http",
        "https://openrouter.ai",
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]]
    });

    const code = await commandMenu(
      { ...env, VK_AGENT_BIN: "/nonexistent/vaultkeepr-agent-xyz" },
      { io, prompter, identity }
    );

    expect(code).toBe(0);
    expect(io.errText.join("")).toContain("vaultkeepr-agent not found");
    expect(io.errText.join("")).toContain("vaultkeepr-agent mandate exited with code 127");
    // The session survived the failure and showed the menu again.
    expect(prompter.selectMessages.filter((line) => line.startsWith("What do you want"))).toHaveLength(2);
  });

  it("surfaces a failing agent binary's exit code, then returns to the menu", async () => {
    const { env, identity } = await preparedVault();
    const binDir = await mkdtemp(join(tmpdir(), "vk-menu-fail-"));
    const failingAgent = join(binDir, "vaultkeepr-agent");
    await writeFile(failingAgent, "#!/bin/sh\necho 'agent refused: no phone' >&2\nexit 3\n");
    await chmod(failingAgent, 0o755);

    const io = captureIO();
    const prompter = scriptedPrompter({
      selects: [
        "agent-mandate",
        "manual",
        "vaultkeepr-agent-http",
        "https://openrouter.ai",
        "30",
        "quit"
      ],
      multis: [[OPENROUTER]]
    });

    const code = await commandMenu(
      { ...env, VK_AGENT_BIN: failingAgent },
      { io, prompter, identity }
    );

    expect(code).toBe(0);
    expect(io.errText.join("")).toContain("vaultkeepr-agent mandate exited with code 3");
    expect(prompter.selectMessages.filter((line) => line.startsWith("What do you want"))).toHaveLength(2);
  });
});
describe("single-shot CLI invocations", () => {
  it("keeps the piped prompter non-interactive (no menu, no multiselect)", async () => {
    const io = captureIO();
    const prompter = plainPrompter(io, async () => "x");
    expect(prompter.interactive).toBe(false);
    expect(await prompter.select({ message: "m", choices: [{ value: "a", label: "A" }] })).toBeNull();
    expect(
      await prompter.multiselect({ message: "m", choices: [{ value: "a", label: "A" }] })
    ).toBeNull();
  });
});