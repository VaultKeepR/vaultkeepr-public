import { NextResponse } from "next/server";
import { getSiteOrigin } from "@/lib/siteUrl";

export async function GET() {
  const origin = getSiteOrigin();
  return NextResponse.redirect(`${origin}/feed.xml`, 301);
}
