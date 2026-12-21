import { NextRequest, NextResponse } from "next/server";
import { saveManagedImage } from "@/lib/blogStore";
import { randomBytes } from "node:crypto";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = new Set(["png", "jpg", "jpeg", "webp", "gif", "avif"]);

function checkAuth(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length);
  return token === process.env.BLOG_API_KEY;
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart body — send field 'file'" },
      { status: 400 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Missing 'file' field (multipart/form-data)" },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File too large (max 5 MB)" },
      { status: 413 }
    );
  }

  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    return NextResponse.json(
      { error: `Unsupported format '${ext}' — allowed: ${Array.from(ALLOWED_EXT).join(", ")}` },
      { status: 415 }
    );
  }

  const base = file.name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "image";

  const name = `${Date.now()}-${randomBytes(4).toString("hex")}-${base}.${ext}`;

  try {
    saveManagedImage(name, Buffer.from(await file.arrayBuffer()));
  } catch (err) {
    console.error("Failed to write blog image:", err);
    return NextResponse.json({ error: "Failed to write image" }, { status: 500 });
  }

  return NextResponse.json(
    { success: true, url: `/api/blog/image/${name}` },
    { status: 201 }
  );
}
