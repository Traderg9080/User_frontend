import { NextResponse } from "next/server";

export const runtime = "nodejs";

// AI requests must use the authenticated backend path (askTraderWorld).
// Keep this endpoint as a clear, non-billable response for older guest clients.
export async function POST() {
  return NextResponse.json(
    { error: "Please sign in or sign up first to use the AI assistant." },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
