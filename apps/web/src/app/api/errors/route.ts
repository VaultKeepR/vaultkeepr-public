import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";













export async function POST(request: NextRequest) {

  if (process.env.ERROR_TRACKING_ENABLED !== "true") {
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  }


  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`errors:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const data = body as Record<string, unknown>;
  const errors = data.errors;

  if (!Array.isArray(errors) || errors.length === 0) {
    return NextResponse.json({ error: "no_errors" }, { status: 400 });
  }


  const reports = errors.slice(0, 10);

  for (const report of reports) {
    if (!report || typeof report !== "object") continue;
    const r = report as Record<string, unknown>;



    console.info(
      "[error-report]",
      JSON.stringify({
        ts: typeof r.ts === "string" ? r.ts : new Date().toISOString(),
        component: typeof r.component === "string" ? r.component.slice(0, 64) : "unknown",
        runtime: typeof r.runtime === "string" ? r.runtime.slice(0, 16) : "unknown",
        message: typeof r.message === "string" ? r.message.slice(0, 500) : "",
        version: typeof r.version === "string" ? r.version.slice(0, 20) : null



      })
    );
  }

  return NextResponse.json({ ok: true, received: reports.length }, { status: 200 });
}