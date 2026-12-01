import { NextResponse } from "next/server";
import { subscriptionModuleCatalog } from "@/data/subscription-module-catalog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.ADMIN_APP_ORIGIN || "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Cache-Control": "no-store, max-age=0",
};

/** Public read-only catalog: it contains menu labels and stable slugs only. */
export async function GET() {
  return NextResponse.json(
    { success: true, data: { version: 1, categories: subscriptionModuleCatalog } },
    { headers: corsHeaders },
  );
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}
