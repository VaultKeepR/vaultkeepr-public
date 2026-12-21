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

const POSTS_DIRNAME = "posts";
const IMAGES_DIRNAME = "images";
const SLUG_PATTERN = /^[a-z0-9-]+$/;
const IMAGE_NAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const IMAGE_EXT_CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif"
};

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
  if (!SLUG_PATTERN.test(slug)) return null;
  try {
    return readFileSync(join(managedPostsDir(), `${slug}.mdx`), "utf-8");
  } catch {
    return null;
  }
}

export function writeManagedPost(slug: string, mdxContent: string): void {
  if (!SLUG_PATTERN.test(slug)) {
    throw new Error(`Invalid blog slug: ${slug}`);
  }
  writeFileSync(join(managedPostsDir(), `${slug}.mdx`), mdxContent, "utf-8");
}

export function deleteManagedPost(slug: string): boolean {
  if (!SLUG_PATTERN.test(slug)) return false;
  const filePath = join(managedPostsDir(), `${slug}.mdx`);
  if (!existsSync(filePath)) return false;
  try {
    unlinkSync(filePath);
  } catch {
    return false;
  }
  return true;
}

export function hasManagedPost(slug: string): boolean {
  if (!SLUG_PATTERN.test(slug)) return false;
  return existsSync(join(managedPostsDir(), `${slug}.mdx`));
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
