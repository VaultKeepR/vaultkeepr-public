import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  deleteManagedPost,
  hasManagedPost,
  readManagedPost,
  writeManagedPost
} from "./blogStore";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "vk-blog-store-"));
  vi.stubEnv("BLOG_STORE_DIR", root);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe("managed blog post store", () => {
  it("writes, reads, checks and deletes a validated slug", () => {
    writeManagedPost("valid-post", "---\ntitle: \"Test\"\n---\nBody");
    expect(hasManagedPost("valid-post")).toBe(true);
    expect(readManagedPost("valid-post")).toContain("Body");
    expect(deleteManagedPost("valid-post")).toBe(true);
    expect(readManagedPost("valid-post")).toBeNull();
    expect(deleteManagedPost("valid-post")).toBe(false);
  });

  it("refuses traversal slugs on every operation", () => {
    for (const bad of ["../escape", "a/b", "", "UPPER", "bad.mdx"]) {
      expect(() => writeManagedPost(bad, "body"), bad).toThrow();
      expect(readManagedPost(bad), bad).toBeNull();
      expect(hasManagedPost(bad), bad).toBe(false);
      expect(deleteManagedPost(bad), bad).toBe(false);
    }
  });

  it("refuses empty or oversized content", () => {
    expect(() => writeManagedPost("valid-post", "")).toThrow();
    expect(() => writeManagedPost("valid-post", "a".repeat(1024 * 1024 + 1))).toThrow();
    expect(hasManagedPost("valid-post")).toBe(false);
  });
});
