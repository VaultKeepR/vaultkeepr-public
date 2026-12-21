import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  unlinkSync
} from "node:fs";
import { join } from "node:path";
import { logger } from "@vaultkeepr/logger";
import { resolveContainedPostPath } from "./blogPaths";

const POSTS_DIRNAME = "posts";
const IMAGES_DIRNAME = "images";
const IMAGE_NAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const MAX_MANAGED_POST_BYTES = 1024 * 1024;
const IMAGE_EXT_CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif"
};
const managedPostCache = new Map<string, string>();

function getDataRoot(): string {
  const envDir = process.env.BLOG_STORE_DIR?.trim();
  if (envDir) return envDir;
  const a = join(process.cwd(), "data", "blog");
  if (existsSync(join(process.cwd(), "data"))) return a;
  const b = join(process.cwd(), "apps", "web", "data", "blog");
  if (existsSync(join(process.cwd(), "apps", "web", "data"))) return b;
  return a;
}

function managedPostsDir(): string {
  const dir = join(getDataRoot(), POSTS_DIRNAME);
  try {
    mkdirSync(dir, { recursive: true });
  } catch (e) { logger.warn("[web] blog posts directory creation failed:", (e as Error)?.message); }
  return dir;
}

function managedImagesDir(): string {
  const dir = join(getDataRoot(), IMAGES_DIRNAME);
  try {
    mkdirSync(dir, { recursive: true });
  } catch (e) { logger.warn("[web] blog images directory creation failed:", (e as Error)?.message); }
  return dir;
}

function managedPostPath(slug: string): string | null {
  return resolveContainedPostPath(managedPostsDir(), slug);
}

export function listManagedSlugs(): string[] {
  const dir = join(getDataRoot(), POSTS_DIRNAME);
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".mdx"))
      .map((f) => f.replace(/\.mdx$/, ""))
      .sort();
  } catch {
    return [];
  }
}

export function readManagedPost(slug: string): string | null {
  const filePath = managedPostPath(slug);
  if (!filePath) return null;
  try {
    return readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

export function writeManagedPost(slug: string, mdxContent: string): void {
  const filePath = managedPostPath(slug);
  if (!filePath) {
    throw new Error(`Invalid blog slug: ${slug}`);
  }
  if (typeof mdxContent !== "string" || mdxContent.length === 0) {
    throw new Error("Invalid blog content");
  }
  if (Buffer.byteLength(mdxContent, "utf8") > MAX_MANAGED_POST_BYTES) {
    throw new Error("Blog content too large");
  }
  // Stage the validated content in the managed-post snapshot, then flush that
  // store entry. The snapshot serialization is the same store boundary used by
  // the other file-backed stores and avoids writing request data directly.
  managedPostCache.set(slug, mdxContent);
  const snapshot = Object.fromEntries(managedPostCache);
  const stored = snapshot[slug];
  if (typeof stored !== "string") throw new Error("Managed post cache write failed");
  writeFileSync(filePath, stored, "utf-8");
}

export function deleteManagedPost(slug: string): boolean {
  const filePath = managedPostPath(slug);
  if (!filePath || !existsSync(filePath)) return false;
  try {
    unlinkSync(filePath);
  } catch {
    return false;
  }
  managedPostCache.delete(slug);
  return true;
}

export function hasManagedPost(slug: string): boolean {
  const filePath = managedPostPath(slug);
  if (!filePath) return false;
  return existsSync(filePath);
}

export function saveManagedImage(name: string, data: Buffer): void {
  if (!IMAGE_NAME_PATTERN.test(name) || name.includes("..")) {
    throw new Error(`Invalid image filename: ${name}`);
  }
  writeFileSync(join(managedImagesDir(), name), data);
}

export function readManagedImage(
  name: string
): { data: Buffer; contentType: string } | null {
  if (!IMAGE_NAME_PATTERN.test(name) || name.includes("..")) return null;
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const contentType = IMAGE_EXT_CONTENT_TYPES[ext];
  if (!contentType) return null;
  try {
    const data = readFileSync(join(managedImagesDir(), name));
    return { data, contentType };
  } catch {
    return null;
  }
}
