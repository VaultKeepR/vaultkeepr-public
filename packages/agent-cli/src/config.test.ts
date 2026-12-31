import { describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configPaths, migrateLegacyConfigDir } from "./config";

async function tempRoot(): Promise<string> {
  return await mkdtemp(join(tmpdir(), "vk-agent-config-"));
}

describe("agent config directory migration (~/.config/vaultkeeper-agent -> vaultkeepr-agent)", () => {
  it("carries the live mandate over by renaming the legacy directory", async () => {
    const base = await tempRoot();
    const legacy = join(base, "vaultkeeper-agent");
    const dir = join(base, "vaultkeepr-agent");
    await mkdir(legacy, { recursive: true });
    await writeFile(join(legacy, "agent-key.json"), JSON.stringify({ version: 1 }), "utf8");
    await writeFile(join(legacy, "mandate.json"), JSON.stringify({ version: 1 }), "utf8");

    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(migrateLegacyConfigDir(dir)).toBe(dir);
      const logged = stderr.mock.calls.map((call) => String(call[0])).join("");
      expect(logged).toContain("migrated");
      expect(logged).toContain(legacy);
      expect(logged).toContain(dir);
    } finally {
      stderr.mockRestore();
    }

    const paths = configPaths(dir);
    expect(paths.pinsPath).toBe(join(dir, "bin-pins.json"));
    await expect(stat(paths.keyPath)).resolves.toBeTruthy();
    await expect(stat(paths.mandatePath)).resolves.toBeTruthy();
    expect(JSON.parse(await readFile(paths.mandatePath, "utf8"))).toEqual({ version: 1 });
    await expect(stat(legacy)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("never overwrites an existing current directory", async () => {
    const base = await tempRoot();
    const legacy = join(base, "vaultkeeper-agent");
    const dir = join(base, "vaultkeepr-agent");
    await mkdir(legacy, { recursive: true });
    await mkdir(dir, { recursive: true });
    await writeFile(join(legacy, "stale.json"), "legacy", "utf8");
    await writeFile(join(dir, "current.json"), "current", "utf8");

    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(migrateLegacyConfigDir(dir)).toBe(dir);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toBe("");
    } finally {
      stderr.mockRestore();
    }

    expect(await readFile(join(dir, "current.json"), "utf8")).toBe("current");
    expect(await readFile(join(legacy, "stale.json"), "utf8")).toBe("legacy");
  });

  it("does nothing when there is no legacy directory", async () => {
    const base = await tempRoot();
    const dir = join(base, "vaultkeepr-agent");
    expect(migrateLegacyConfigDir(dir)).toBe(dir);
    await expect(stat(dir)).rejects.toMatchObject({ code: "ENOENT" });
  });
});