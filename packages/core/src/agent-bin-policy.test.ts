import { describe, it, expect } from "vitest";
import {
  InterpreterBinRefusedError,
  assertAllowedAgentBin,
  blockedInterpreterBin,
  isInterpreterBin
} from "./agent-bin-policy";

describe("agent interpreter blacklist", () => {
  it("accepts ordinary CLI tools", () => {
    for (const bin of ["gh", "stripe", "wrangler", "aws", "gcloud", "/usr/local/bin/gh"]) {
      expect(isInterpreterBin(bin)).toBe(false);
      expect(blockedInterpreterBin(bin)).toBeNull();
      expect(() => assertAllowedAgentBin(bin)).not.toThrow();
    }
  });

  it("refuses the shells and the runtimes named by the mandate policy", () => {
    for (const bin of [
      "bash",
      "sh",
      "zsh",
      "dash",
      "ksh",
      "fish",
      "node",
      "deno",
      "bun",
      "ruby",
      "perl",
      "hermes"
    ]) {
      expect(isInterpreterBin(bin)).toBe(true);
    }
  });

  it("refuses python regardless of the version suffix", () => {
    expect(isInterpreterBin("python")).toBe(true);
    expect(isInterpreterBin("python3")).toBe(true);
    expect(isInterpreterBin("python3.11")).toBe(true);
    expect(isInterpreterBin("/usr/bin/python3.11")).toBe(true);
  });

  it("matches on the resolved base name, including a shell path", () => {
    expect(isInterpreterBin("/bin/bash")).toBe(true);
    expect(isInterpreterBin("/usr/bin/env")).toBe(false);
    expect(isInterpreterBin("C:\\Windows\\System32\\bash.exe")).toBe(true);
    expect(isInterpreterBin("/opt/powershell")).toBe(true);
  });

  it("names the offending base name and throws a typed error", () => {
    expect(blockedInterpreterBin("/usr/bin/bash")).toBe("bash");
    let error: unknown;
    try {
      assertAllowedAgentBin("bash");
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(InterpreterBinRefusedError);
    expect((error as InterpreterBinRefusedError).bin).toBe("bash");
    expect((error as Error).message).toContain("interpréteur");
  });
});
