import { NextRequest, NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readManagedImage } from "@/lib/blogStore";

// Serves article covers from the content directory (apps/web/content/blog/
// images) at request time, so a new post + cover file works without rebuild.
// Managed-store images (uploaded through /api/blog) win if present.
export const dynamic = "force-dynamic";

const NAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif"
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{name: string;}> }
) {
  const { name } = await params;
  if (!NAME_PATTERN.test(name)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const managed = readManagedImage(name);
  if (managed) {
    return new NextResponse(new Uint8Array(managed.data), {
      status: 200,
      headers: {
        "Content-Type": managed.contentType,
        "Cache-Control": "public, max-age=86400"
      }
    });
  }

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const contentType = CONTENT_TYPES[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let data: Buffer;
  try {
    data = readFileSync(join(process.cwd(), "content", "blog", "images", name));
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400"
    }
  });
}
