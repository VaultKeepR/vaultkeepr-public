import { mkdtempSync, mkdirSync, rmSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveBlogLastmod } from "@/lib/blogLastmod";

const created: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "blog-lastmod-"));
  created.push(root);
  mkdirSync(join(root, "content", "blog"), { recursive: true });
  mkdirSync(join(root, "data", "blog", "posts"), { recursive: true });
  return root;
}

function touch(path: string, iso: string) {
  writeFileSync(path, "---\ntitle: t\n---\n", "utf-8");
  const when = new Date(iso);
  utimesSync(path, when, when);
}

afterEach(() => {
  while (created.length) {
    const dir = created.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("resolveBlogLastmod", () => {
  it("keeps the declared date for a versioned post, whatever its mtime", () => {
    const root = makeRoot();
    touch(join(root, "content", "blog", "tracked-post.mdx"), "2026-12-20T00:00:00Z");
    const lm = resolveBlogLastmod(
      { slug: "tracked-post", date: "2026-11-01" },
      { cwd: root }
    );
    expect(lm.toISOString()).toBe(new Date("2026-11-01").toISOString());
  });

  it("takes the later of content date and store file mtime", () => {
    const root = makeRoot();
    touch(join(root, "data", "blog", "posts", "managed-post.mdx"), "2026-12-12T09:00:00Z");
    const lm = resolveBlogLastmod(
      { slug: "managed-post", date: "2026-10-01" },
      { cwd: root }
    );
    expect(lm.toISOString()).toBe("2026-12-12T09:00:00.000Z");
  });

  it("keeps the content date when the store file is older", () => {
    const root = makeRoot();
    touch(join(root, "data", "blog", "posts", "managed-post.mdx"), "2026-11-01T00:00:00Z");
    const lm = resolveBlogLastmod(
      { slug: "managed-post", date: "2026-12-01", modified: "2026-12-02" },
      { cwd: root }
    );
    expect(lm.toISOString()).toBe(new Date("2026-12-02").toISOString());
  });

  it("falls back to the declared date when no source file exists", () => {
    const root = makeRoot();
    const lm = resolveBlogLastmod(
      { slug: "missing-post", date: "2026-10-05" },
      { cwd: root }
    );
    expect(lm.toISOString()).toBe(new Date("2026-10-05").toISOString());
  });

  it("rejects an unexpected slug shape without touching the filesystem", () => {
    const root = makeRoot();
    const lm = resolveBlogLastmod(
      { slug: "../etc/passwd", date: "2026-10-05" },
      { cwd: root }
    );
    expect(lm.toISOString()).toBe(new Date("2026-10-05").toISOString());
  });
});
