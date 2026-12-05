import { describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configPaths, migrateLegacyConfigDir } from "../config";

async function tempRoot(): Promise<string> {
  return await mkdtemp(join(tmpdir(), "vk-cli-config-"));
}

describe("config directory migration (~/.config/vaultkeeper -> vaultkeepr)", () => {
  it("renames the legacy paired directory and keeps its files", async () => {
    const base = await tempRoot();
    const legacy = join(base, "vaultkeeper");
    const dir = join(base, "vaultkeepr");
    await mkdir(legacy, { recursive: true });
    await writeFile(join(legacy, "identity.json"), JSON.stringify({ version: 1 }), "utf8");
    await writeFile(
      join(legacy, "vault.json"),
      JSON.stringify({ version: 1, createdAt: "2026-01-01T00:00:00.000Z", entries: [], folders: [] }),
      "utf8"
    );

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
    await expect(stat(paths.identityPath)).resolves.toBeTruthy();
    await expect(stat(paths.vaultPath)).resolves.toBeTruthy();
    expect(JSON.parse(await readFile(paths.identityPath, "utf8"))).toEqual({ version: 1 });
    // The rename moved the directory: no copy, no leftover.
    await expect(stat(legacy)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("never overwrites an existing current directory", async () => {
    const base = await tempRoot();
    const legacy = join(base, "vaultkeeper");
    const dir = join(base, "vaultkeepr");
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
    const dir = join(base, "vaultkeepr");
    expect(migrateLegacyConfigDir(dir)).toBe(dir);
    await expect(stat(dir)).rejects.toMatchObject({ code: "ENOENT" });
  });
});