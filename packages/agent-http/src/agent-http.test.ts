import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it
} from "vitest";
import { createServer, type Server } from "node:http";
import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import {
  generatePairKeypair,
  issueAgentMandate,
  type AgentMandateAllowedCommand,
  type VaultEntry
} from "@vaultkeepr/core";
import {
  configPaths,
  envKeyForEntry,
  pinBinary,
  runCommand as runAgentCommand,
  saveMandate,
  urlAllowKeyForEntry,
  type CommandIO,
  type SpawnLike
} from "@vaultkeepr/agent-cli";
import { build } from "tsup";
import {
  DEFAULT_HEADER,
  assertAllowedUrl,
  defaultPrefixFor,
  forgeHeader,
  isLoopbackHost,
  parseHttpArgs,
  readAllowedUrlPrefixes,
  redactedUrl,
  runHttpCommand,
  type FetchLike
} from "./index";

const NOW = 1_700_000_000_000;

const ENTRY_STRIPE: VaultEntry = {
  id: "entry-stripe",
  url: "https://api.stripe.com",
  username: "agent@vaultkeepr.test",
  password: "stripe-secret-value",
  title: "Stripe"
};

const SECRET = ENTRY_STRIPE.password as string;

function captureIo(): { io: CommandIO; stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    io: {
      out: (text) => stdout.push(text),
      err: (text) => stderr.push(text)
    }
  };
}

function expectNoSecret(text: string): void {
  expect(text).not.toContain(SECRET);
}

interface FakeFetchResult {
  status?: number;
  body?: string;
}
function fakeFetch(result: FakeFetchResult = {}): {
  impl: FetchLike;
  calls: { url: string; init?: { method?: string; headers?: Record<string, string>; body?: string } }[];
} {
  const calls: { url: string; init?: { method?: string; headers?: Record<string, string>; body?: string } }[] = [];
  const impl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const status = result.status ?? 200;
    const body = result.body ?? '{"ok":true}';
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => body
    };
  };
  return { impl, calls };
}

describe("parseHttpArgs", () => {
  it("parses entryId, method, url and body with the default header", () => {
    const parsed = parseHttpArgs(["entry-stripe", "--", "GET", "https://api.stripe.com/v1/me"]);
    expect(parsed.error).toBeUndefined();
    expect(parsed.entryId).toBe("entry-stripe");
    expect(parsed.header).toBe(DEFAULT_HEADER);
    expect(parsed.method).toBe("GET");
    expect(parsed.url).toBe("https://api.stripe.com/v1/me");
    expect(parsed.body).toBeUndefined();
  });

  it("accepts a body and custom header/prefix", () => {
    const parsed = parseHttpArgs([
      "entry-openai",
      "--header",
      "x-api-key",
      "--prefix",
      "",
      "--",
      "POST",
      "https://api.openai.com/v1/completions",
      '{"prompt":"hi"}'
    ]);
    expect(parsed.error).toBeUndefined();
    expect(parsed.header).toBe("x-api-key");
    expect(parsed.prefix).toBe("");
    expect(parsed.body).toBe('{"prompt":"hi"}');
  });

  it("accepts --header= and --prefix= empty forms", () => {
    const parsed = parseHttpArgs([
      "e",
      "--header=x-api-key",
      "--prefix=",
      "--",
      "GET",
      "https://a.test/"
    ]);
    expect(parsed.error).toBeUndefined();
    expect(parsed.header).toBe("x-api-key");
    expect(parsed.prefix).toBe("");
  });

  it("refuses a missing separator", () => {
    expect(parseHttpArgs(["entry-stripe"]).error).toContain("--");
  });

  it("refuses a second positional before the separator", () => {
    expect(parseHttpArgs(["e", "GET", "--", "GET", "https://a.test/"]).error).toContain(
      "unexpected argument"
    );
  });

  it("refuses an unknown option", () => {
    expect(parseHttpArgs(["e", "--nope", "--", "GET", "https://a.test/"]).error).toContain(
      "option inconnue"
    );
  });

  it("refuses too many request arguments", () => {
    expect(
      parseHttpArgs(["e", "--", "GET", "https://a.test/", "a", "b"]).error
    ).toContain("too many arguments");
  });

  it("refuses a missing entry id", () => {
    expect(parseHttpArgs(["--", "GET", "https://a.test/"]).error).toContain("entry id");
  });
});

describe("forgeHeader", () => {
  it("forges Authorization: Bearer by default", () => {
    const envKey = envKeyForEntry("entry-stripe");
    const header = forgeHeader({
      entryId: "entry-stripe",
      header: DEFAULT_HEADER,
      env: { [envKey]: SECRET }
    });
    expect(header).toEqual({ name: "authorization", value: `Bearer ${SECRET}` });
  });

  it("forges a raw API-specific header (no prefix)", () => {
    const envKey = envKeyForEntry("entry-stripe");
    const header = forgeHeader({
      entryId: "entry-stripe",
      header: "x-api-key",
      env: { [envKey]: SECRET }
    });
    expect(header).toEqual({ name: "x-api-key", value: SECRET });
  });

  it("honours an explicit prefix", () => {
    const envKey = envKeyForEntry("entry-stripe");
    const header = forgeHeader({
      entryId: "entry-stripe",
      header: "authorization",
      prefix: "Basic ",
      env: { [envKey]: SECRET }
    });
    expect(header.value).toBe(`Basic ${SECRET}`);
  });

  it("refuses when no value was injected, without leaking anything", () => {
    let message = "";
    try {
      forgeHeader({ entryId: "entry-stripe", header: DEFAULT_HEADER, env: {} });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("entry-stripe");
    expect(message).toContain("vaultkeepr-agent run");
    expectNoSecret(message);
  });

  it("defaultPrefixFor is Bearer only for authorization", () => {
    expect(defaultPrefixFor("Authorization")).toBe("Bearer ");
    expect(defaultPrefixFor("AUTHORIZATION")).toBe("Bearer ");
    expect(defaultPrefixFor("x-api-key")).toBe("");
  });
});

describe("URL policy", () => {
  it("allows https anywhere", () => {
    expect(assertAllowedUrl("https://api.stripe.com/v1/me").protocol).toBe("https:");
  });

  it("allows plain http only towards loopback", () => {
    expect(assertAllowedUrl("http://127.0.0.1:8080/x").hostname).toBe("127.0.0.1");
    expect(assertAllowedUrl("http://localhost:8080/x").hostname).toBe("localhost");
    expect(isLoopbackHost("[::1]")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);
    expect(isLoopbackHost("127.5.6.7")).toBe(true);
  });

  it("refuses plain http towards a remote host", () => {
    expect(() => assertAllowedUrl("http://api.stripe.com/v1/me")).toThrow(/https/);
  });

  it("refuses non-http schemes", () => {
    expect(() => assertAllowedUrl("ftp://api.stripe.com/x")).toThrow();
    expect(() => assertAllowedUrl("not a url")).toThrow();
  });

  it("redactedUrl keeps origin + path and drops query/fragment", () => {
    expect(redactedUrl("https://api.stripe.com/v1/me?api_key=leak#frag")).toBe(
      "https://api.stripe.com/v1/me"
    );
  });
});

describe("readAllowedUrlPrefixes (mandate domain allowlist)", () => {
  it("returns null when the mandate carried no allowlist", () => {
    expect(readAllowedUrlPrefixes({}, "entry-stripe")).toBeNull();
    expect(
      readAllowedUrlPrefixes({ [urlAllowKeyForEntry("entry-stripe")]: "" }, "entry-stripe")
    ).toBeNull();
  });

  it("parses the JSON array the CLI injected beside the value", () => {
    const env = {
      [urlAllowKeyForEntry("entry-stripe")]: JSON.stringify([
        "https://api.stripe.com"
      ])
    };
    expect(readAllowedUrlPrefixes(env, "entry-stripe")).toEqual([
      "https://api.stripe.com"
    ]);
  });

  it("fails closed on a malformed or empty allowlist", () => {
    const key = urlAllowKeyForEntry("entry-stripe");
    expect(() => readAllowedUrlPrefixes({ [key]: "not json" }, "entry-stripe")).toThrow(
      /unreadable/
    );
    expect(() => readAllowedUrlPrefixes({ [key]: "[]" }, "entry-stripe")).toThrow(
      /invalid/
    );
    expect(() =>
      readAllowedUrlPrefixes({ [key]: JSON.stringify([1]) }, "entry-stripe")
    ).toThrow(/invalid/);
  });
});

describe("runHttpCommand (injected fetch)", () => {
  let configDir: string;
  let logPath: string;

  beforeEach(async () => {
    configDir = await mkdtemp(join(tmpdir(), "vk-agent-http-"));
    logPath = configPaths(configDir).logPath;
  });
  afterEach(async () => {
    await rm(configDir, { recursive: true, force: true });
  });

  function run(argv: string[], env: NodeJS.ProcessEnv, fetchImpl: FetchLike) {
    const captured = captureIo();
    return {
      captured,
      result: runHttpCommand({
        argv,
        env,
        io: captured.io,
        fetchImpl,
        logPath,
        now: () => NOW
      })
    };
  }

  const envWithSecret = { PATH: "", HOME: "", [envKeyForEntry("entry-stripe")]: SECRET };

  it("forges the header, sends the body and prints only the response", async () => {
    const { impl, calls } = fakeFetch({ body: '{"id":"obj_1"}' });
    const { captured, result } = run(
      ["entry-stripe", "--", "POST", "https://api.stripe.com/v1/charges", '{"amount":1}'],
      envWithSecret,
      impl
    );
    const code = await result;

    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.stripe.com/v1/charges");
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[0].init?.headers?.authorization).toBe(`Bearer ${SECRET}`);
    expect(calls[0].init?.headers?.["Content-Type"]).toBe("application/json");
    expect(calls[0].init?.body).toBe('{"amount":1}');

    const stdout = captured.stdout.join("");
    const stderr = captured.stderr.join("");
    expect(stdout).toContain('"id":"obj_1"');
    expect(stderr).toContain("HTTP 200 POST");
    expectNoSecret(stdout + stderr);

    const log = await readFile(logPath, "utf8");
    expect(log).toContain('"kind":"http"');
    expect(log).toContain('"entryId":"entry-stripe"');
    expect(log).toContain('"url":"https://api.stripe.com/v1/charges"');
    expectNoSecret(log);
    expect((await stat(logPath)).mode & 0o777).toBe(0o600);
  });

  it("returns 1 on a non-2xx response but still exposes the body", async () => {
    const { impl } = fakeFetch({ status: 402, body: '{"error":"card_declined"}' });
    const { captured, result } = run(
      ["entry-stripe", "--", "GET", "https://api.stripe.com/v1/me"],
      envWithSecret,
      impl
    );
    expect(await result).toBe(1);
    expect(captured.stdout.join("")).toContain("card_declined");
    expect(captured.stderr.join("")).toContain("HTTP 402");
    expectNoSecret(captured.stdout.join("") + captured.stderr.join(""));
  });

  it("refuses when no value was injected (no request is sent)", async () => {
    const { impl, calls } = fakeFetch();
    const { captured, result } = run(
      ["entry-stripe", "--", "GET", "https://api.stripe.com/v1/me"],
      { PATH: "", HOME: "" },
      impl
    );
    expect(await result).toBe(1);
    expect(calls).toHaveLength(0);
    expect(captured.stderr.join("")).toContain("vaultkeepr-agent run");
    expectNoSecret(captured.stderr.join(""));
  });

  it("refuses plain http towards a remote host (no request is sent)", async () => {
    const { impl, calls } = fakeFetch();
    const { captured, result } = run(
      ["entry-stripe", "--", "GET", "http://api.stripe.com/v1/me"],
      envWithSecret,
      impl
    );
    expect(await result).toBe(1);
    expect(calls).toHaveLength(0);
    expectNoSecret(captured.stderr.join(""));
  });

  it("refuses an unsupported method", async () => {
    const { impl, calls } = fakeFetch();
    const { result } = run(
      ["entry-stripe", "--", "TRACE", "https://api.stripe.com/"],
      envWithSecret,
      impl
    );
    expect(await result).toBe(2);
    expect(calls).toHaveLength(0);
  });

  it("fails closed when the journal cannot be written", async () => {
    const { impl, calls } = fakeFetch();
    const captured = captureIo();
    const code = await runHttpCommand({
      argv: ["entry-stripe", "--", "GET", "https://api.stripe.com/v1/me"],
      env: envWithSecret,
      io: captured.io,
      fetchImpl: impl,
      logPath: join(configDir, "missing-dir", "access.log"),
      now: () => NOW
    });
    expect(code).toBe(1);
    expect(calls).toHaveLength(0);
    expectNoSecret(captured.stderr.join(""));
  });

  const envWithAllowlist = (prefixes: string[]): NodeJS.ProcessEnv => ({
    ...envWithSecret,
    [urlAllowKeyForEntry("entry-stripe")]: JSON.stringify(prefixes)
  });

  it("sends the request when the URL matches the mandate's domain allowlist", async () => {
    const { impl, calls } = fakeFetch({ body: '{"ok":true}' });
    const { result } = run(
      ["entry-stripe", "--", "GET", "https://api.stripe.com/v1/me"],
      envWithAllowlist(["https://api.stripe.com"]),
      impl
    );
    expect(await result).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.stripe.com/v1/me");
  });

  it("refuses a URL outside the mandate's domains and records the refusal", async () => {
    const { impl, calls } = fakeFetch();
    const { captured, result } = run(
      ["entry-stripe", "--", "GET", "https://evil.example.com/v1/me"],
      envWithAllowlist(["https://api.stripe.com"]),
      impl
    );
    expect(await result).toBe(1);
    expect(calls).toHaveLength(0);
    expect(captured.stderr.join("")).toContain("domains allowed");
    expectNoSecret(captured.stdout.join("") + captured.stderr.join(""));

    const log = await readFile(logPath, "utf8");
    expect(log).toContain('"refused":true');
    expect(log).toContain("https://evil.example.com/v1/me");
    expectNoSecret(log);
  });

  it("fails closed when the injected allowlist is malformed", async () => {
    const { impl, calls } = fakeFetch();
    const { result } = run(
      ["entry-stripe", "--", "GET", "https://api.stripe.com/v1/me"],
      {
        ...envWithSecret,
        [urlAllowKeyForEntry("entry-stripe")]: "not json"
      },
      impl
    );
    expect(await result).toBe(1);
    expect(calls).toHaveLength(0);
  });
});

describe("end-to-end: mandate → vaultkeepr-agent run → wrapper → mock API", () => {
  let workDir: string;
  let cliJs: string;
  let server: Server;
  let serverUrl: string;
  const received: string[] = [];

  beforeAll(async () => {
    const srcDir = dirname(fileURLToPath(import.meta.url));
    // Build inside the package so the spawned bundle resolves its external
    // sibling `@vaultkeepr/agent-cli` from the workspace node_modules.
    workDir = join(srcDir, "..", ".e2e-build");
    await rm(workDir, { recursive: true, force: true });
    // Build the wrapper to a throw-away bundle so the test spawns the real
    // binary, exactly like a user would, without depending on a prior build.
    await build({
      config: false,
      entry: { cli: join(srcDir, "bin.ts") },
      outDir: workDir,
      format: ["esm"],
      target: "node20",
      dts: false,
      clean: true,
      silent: true,
      noExternal: ["@vaultkeepr/core"]
    });
    cliJs = join(workDir, "cli.js");

    server = createServer((req, res) => {
      received.push(req.headers.authorization ?? "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const port = (server.address() as AddressInfo).port;
    serverUrl = `http://127.0.0.1:${port}/v1/me`;
  }, 180000);

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(workDir, { recursive: true, force: true });
  });

  it("carries the forged header and never exposes the value to the agent", async () => {
    const tempHome = await mkdtemp(join(tmpdir(), "vk-agent-http-home-"));
    const configDir = join(tempHome, ".config", "vaultkeepr-agent");
    await pinBinary({ configDir, bin: process.execPath, pathEnv: process.env.PATH ?? "" });
    try {
      // 1. A mandate that allows only this wrapper, for this entry, with GET.
      const keypair = generatePairKeypair();
      const allowedCommands: AgentMandateAllowedCommand[] = [
        {
          entryId: ENTRY_STRIPE.id,
          bin: process.execPath,
          argvPrefix: [cliJs, ENTRY_STRIPE.id, "--", "GET"]
        }
      ];
      const mandate = issueAgentMandate(keypair.publicKeyHex, {
        agent: "hermes",
        entries: [ENTRY_STRIPE],
        allowedCommands,
        now: NOW
      });
      await saveMandate(configDir, mandate, keypair.privateKey);

      // 2. Run the wrapper through the CLI, with a real spawned process whose
      //    output we capture (agent-cli inherits stdio by default).
      let childStdout = "";
      let childStderr = "";
      const spawnImpl: SpawnLike = (
        command: string,
        args: readonly string[],
        options: SpawnOptions
      ): ChildProcess => {
        const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
        child.stdout?.on("data", (chunk) => {
          childStdout += String(chunk);
        });
        child.stderr?.on("data", (chunk) => {
          childStderr += String(chunk);
        });
        return child;
      };

      const captured = captureIo();
      const code = await runAgentCommand({
        argv: [process.execPath, cliJs, ENTRY_STRIPE.id, "--", "GET", serverUrl],
        configDir,
        io: captured.io,
        now: () => NOW,
        env: { PATH: process.env.PATH ?? "", HOME: tempHome },
        spawnImpl
      });

      // 3. The request reached the mock API with the forged header.
      expect(code).toBe(0);
      expect(received).toEqual([`Bearer ${SECRET}`]);
      expect(childStdout).toContain('"ok":true');

      // 4. The value appears nowhere the agent can read.
      expectNoSecret(childStdout + childStderr);
      expectNoSecret(captured.stdout.join("") + captured.stderr.join(""));
      for (const arg of [process.execPath, cliJs, ENTRY_STRIPE.id, "--", "GET", serverUrl]) {
        expect(arg).not.toContain(SECRET);
      }

      // 5. The journal (CLI line + wrapper line) records no value.
      const log = await readFile(configPaths(configDir).logPath, "utf8");
      expect(log).toContain('"kind":"http"');
      expect(log).toContain(`"entryId":"${ENTRY_STRIPE.id}"`);
      expect(log).toContain('"method":"GET"');
      expectNoSecret(log);
    } finally {
      await rm(tempHome, { recursive: true, force: true });
    }
  }, 60000);

  it("enforces the rule's allowedUrlPrefixes: allowed origin passes, other refused", async () => {
    const tempHome = await mkdtemp(join(tmpdir(), "vk-agent-http-domains-"));
    const configDir = join(tempHome, ".config", "vaultkeepr-agent");
    await pinBinary({ configDir, bin: process.execPath, pathEnv: process.env.PATH ?? "" });
    const origin = new URL(serverUrl).origin;
    try {
      const keypair = generatePairKeypair();
      const allowedCommands: AgentMandateAllowedCommand[] = [
        {
          entryId: ENTRY_STRIPE.id,
          bin: process.execPath,
          argvPrefix: [cliJs, ENTRY_STRIPE.id, "--", "GET"],
          allowedUrlPrefixes: [origin]
        }
      ];
      const mandate = issueAgentMandate(keypair.publicKeyHex, {
        agent: "hermes",
        entries: [ENTRY_STRIPE],
        allowedCommands,
        now: NOW
      });
      await saveMandate(configDir, mandate, keypair.privateKey);

      let childStderr = "";
      const spawnImpl: SpawnLike = (
        command: string,
        args: readonly string[],
        options: SpawnOptions
      ): ChildProcess => {
        const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
        child.stderr?.on("data", (chunk) => {
          childStderr += String(chunk);
        });
        return child;
      };

      const runWrapper = (url: string) => {
        const captured = captureIo();
        return runAgentCommand({
          argv: [process.execPath, cliJs, ENTRY_STRIPE.id, "--", "GET", url],
          configDir,
          io: captured.io,
          now: () => NOW,
          env: { PATH: process.env.PATH ?? "", HOME: tempHome },
          spawnImpl
        }).then((code: number) => ({ code, captured }));
      };

      const before = received.length;
      const allowed = await runWrapper(serverUrl);
      expect(allowed.code).toBe(0);
      expect(received.length).toBe(before + 1);
      expect(received[before]).toBe(`Bearer ${SECRET}`);

      const refused = await runWrapper("http://127.0.0.1:1/v1/me");
      expect(refused.code).toBe(1);
      // No request left for the other origin.
      expect(received.length).toBe(before + 1);
      expectNoSecret(childStderr);
      expectNoSecret(refused.captured.stdout.join("") + refused.captured.stderr.join(""));

      const log = await readFile(configPaths(configDir).logPath, "utf8");
      expect(log).toContain('"refused":true');
      expect(log).toContain("http://127.0.0.1:1/v1/me");
      expectNoSecret(log + childStderr);
    } finally {
      await rm(tempHome, { recursive: true, force: true });
    }
  }, 60000);
});
