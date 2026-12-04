import { describe, expect, it } from "vitest";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { main, parseArgs, USAGE } from "../cli";
import { completionScript } from "../commands";
import { ENTRY_KINDS } from "../entries";

function captureStreams() {
  const out: string[] = [];
  const err: string[] = [];
  const originalOut = process.stdout.write.bind(process.stdout);
  const originalErr = process.stderr.write.bind(process.stderr);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    out.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    err.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  return {
    out,
    err,
    restore: () => {
      process.stdout.write = originalOut;
      process.stderr.write = originalErr;
    }
  };
}

describe("argument parsing", () => {
  it("reads --kind with a separate or inline value", () => {
    expect(parseArgs(["list", "--kind", "api"]).values.get("--kind")).toBe("api");
    expect(parseArgs(["list", "--kind=api"]).values.get("--kind")).toBe("api");
  });

  it("rejects unknown options and missing values", () => {
    expect(parseArgs(["--nope"]).error).toMatch(/unknown option/);
    expect(parseArgs(["--kind"]).error).toMatch(/expects a value/);
  });

  it("collects positional arguments", () => {
    const parsed = parseArgs(["GitHub", "--reveal"]);
    expect(parsed.positional).toEqual(["GitHub"]);
    expect(parsed.flags.has("--reveal")).toBe(true);
  });

  it("reads --write with a separate or inline value", () => {
    expect(parseArgs(["get", "GitHub", "--write", "/tmp/token"]).values.get("--write")).toBe(
      "/tmp/token"
    );
    expect(parseArgs(["get", "GitHub", "--write=/tmp/token"]).values.get("--write")).toBe(
      "/tmp/token"
    );
    expect(parseArgs(["get", "GitHub", "--write"]).error).toMatch(/expects a value/);
  });
});

describe("cli dispatch", () => {
  it("prints usage on --help and returns 0", async () => {
    const io = captureStreams();
    try {
      const code = await main(["--help"]);
      expect(code).toBe(0);
      expect(io.out.join("")).toContain("vaultkeepr");
      expect(io.out.join("")).toContain("Pair a terminal");
    } finally {
      io.restore();
    }
  });

  it("returns 1 with no argument (usage hint) and 2 on an unknown command", async () => {
    const io = captureStreams();
    try {
      expect(await main([])).toBe(1);
      expect(await main(["frobnicate"])).toBe(2);
    } finally {
      io.restore();
    }
  });

  it("returns 2 when get has no entry or add has no kind", async () => {
    const io = captureStreams();
    try {
      expect(await main(["get"])).toBe(2);
      expect(await main(["add"])).toBe(2);
    } finally {
      io.restore();
    }
  });

  it("returns 2 for an invalid --kind", async () => {
    const io = captureStreams();
    try {
      const exit = await main(["list", "--kind", "nope", "--offline"], {
        VK_CONFIG_DIR: "/nonexistent-vk-cli-test"
      });
      expect(exit).toBe(2);
      expect(io.err.join("")).toMatch(/--kind expects/);
    } finally {
      io.restore();
    }
  });

  it("prints the version", async () => {
    const io = captureStreams();
    try {
      expect(await main(["--version"])).toBe(0);
      expect(io.out.join("")).toMatch(/^vaultkeepr \d+\.\d+\.\d+/);
    } finally {
      io.restore();
    }
  });
});

describe("completions", () => {
  it("emits bash and zsh scripts naming every command and kind", () => {
    const bash = completionScript("bash");
    expect(bash).toContain("complete -F _vaultkeepr vaultkeepr");
    for (const kind of ENTRY_KINDS) expect(bash).toContain(kind);
    const zsh = completionScript("zsh");
    expect(zsh.startsWith("#compdef vaultkeepr")).toBe(true);
  });

  it("refuses an unknown shell", async () => {
    const io = captureStreams();
    try {
      expect(await main(["completions", "fish"])).toBe(2);
    } finally {
      io.restore();
    }
  });
});

describe("security guards", () => {
  it("never console.logs outside the executable entry point", async () => {
    const srcDir = new URL("../", import.meta.url).pathname;
    const files = (await readdir(srcDir, { recursive: true })).filter(
      (name) => name.endsWith(".ts") && !name.includes("__tests__")
    );
    const offenders: string[] = [];
    for (const file of files) {
      const content = await readFile(join(srcDir, file), "utf8");
      if (/\bconsole\.(log|error|warn|debug|info)\b/.test(content)) offenders.push(file);
    }
    // Output goes through the injected `CliIO`, never through console.*.
    expect(offenders).toEqual([]);
  });

  it("offers no flag that could carry a secret through argv", () => {
    for (const flag of ["--password", "--value", "--secret", "--token"]) {
      expect(parseArgs([flag, "x"]).error).toMatch(/unknown option/);
      expect(parseArgs([`${flag}=x`]).error).toMatch(/unknown option/);
    }
  });
});

describe("usage text", () => {
  it("states the human/agent separation and the no-password rule", () => {
    expect(USAGE).toContain("no master password is");
    expect(USAGE).toContain("never passed as an argument");
  });

  it("documents the three safe secret patterns and the npm stdin pitfall", () => {
    expect(USAGE).toContain("--write <path>");
    expect(USAGE).toContain("Clipboard, zero display");
    expect(USAGE).toContain("Secret to a file");
    expect(USAGE).toContain("Pipe into a tool that consumes stdin");
    expect(USAGE).toContain("never pipe --reveal to a terminal");
    expect(USAGE).toContain("npm config set <key> -");
  });
});