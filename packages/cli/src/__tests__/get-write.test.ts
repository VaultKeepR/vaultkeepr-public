import { describe, expect, it } from "vitest";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runGet } from "../commands";
import { saveLocalVault } from "../vault-store";
import { saveIdentity } from "../identity";
import { captureIO, entry, fakeIdentity, fakeTransport, fakeVault, tempPaths } from "./helpers";

async function preparedVault() {
  const paths = await tempPaths();
  const identity = fakeIdentity();
  await saveIdentity(paths.identityPath, identity);
  const vault = fakeVault([
    entry({ id: "aaaaaaaa-1111", title: "GitHub", username: "alice", password: "gh-secret" })
  ]);
  await saveLocalVault(paths.vaultPath, identity, { vault, base: null }, 1);
  return paths;
}

describe("get --write", () => {
  it("writes only the value, mode 600, and never prints the value", async () => {
    const paths = await preparedVault();
    const dir = await mkdtemp(join(tmpdir(), "vk-write-"));
    const target = join(dir, "token");
    const io = captureIO();
    const code = await runGet({
      paths,
      io,
      query: "GitHub",
      writePath: target,
      transport: fakeTransport(),
      offline: true,
      colors: false,
      locale: "en"
    });
    expect(code).toBe(0);
    expect(await readFile(target, "utf8")).toBe("gh-secret");
    expect((await stat(target)).mode & 0o777).toBe(0o600);
    const text = io.outText.join("") + io.errText.join("");
    expect(text).not.toContain("gh-secret");
    expect(text).toContain(target);
  });

  it("overwrites an existing file and keeps mode 600", async () => {
    const paths = await preparedVault();
    const dir = await mkdtemp(join(tmpdir(), "vk-write-"));
    const target = join(dir, "token");
    await writeFile(target, "old", { mode: 0o644 });
    const io = captureIO();
    const code = await runGet({
      paths,
      io,
      query: "GitHub",
      writePath: target,
      transport: fakeTransport(),
      offline: true,
      colors: false
    });
    expect(code).toBe(0);
    expect(await readFile(target, "utf8")).toBe("gh-secret");
    expect((await stat(target)).mode & 0o777).toBe(0o600);
  });

  it("fails with the same not-found error and writes nothing", async () => {
    const paths = await preparedVault();
    const dir = await mkdtemp(join(tmpdir(), "vk-write-"));
    const target = join(dir, "token");
    const io = captureIO();
    const code = await runGet({
      paths,
      io,
      query: "nope",
      writePath: target,
      transport: fakeTransport(),
      offline: true,
      colors: false
    });
    expect(code).toBe(1);
    expect(io.errText.join("")).toMatch(/no entry matches/);
    await expect(stat(target)).rejects.toThrow();
  });

  it("localizes the confirmation in French", async () => {
    const paths = await preparedVault();
    const dir = await mkdtemp(join(tmpdir(), "vk-write-"));
    const target = join(dir, "token");
    const io = captureIO();
    const code = await runGet({
      paths,
      io,
      query: "GitHub",
      writePath: target,
      transport: fakeTransport(),
      offline: true,
      colors: false,
      locale: "fr"
    });
    expect(code).toBe(0);
    expect(io.outText.join("")).toContain("valeur écrite");
    expect(io.outText.join("")).not.toContain("gh-secret");
  });
});
