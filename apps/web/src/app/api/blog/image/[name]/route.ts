import { NextRequest, NextResponse } from "next/server";
import { readManagedImage } from "@/lib/blogStore";

interface Props {
  params: Promise<{name: string;}>;
}

export async function GET(
request: NextRequest,
{ params }: Props)
{
  const { name } = await params;
  const image = readManagedImage(name);

  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(image.data), {
    status: 200,
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable"
    }
  });
}
