import { NextResponse } from "next/server";
import { closeSession, scrapeSkuRaw } from "@/lib/liveImport/browser";
import { parseLiveSku } from "@/lib/liveImport/parseSku";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const sku = String(body?.sku ?? "").trim();
    if (!/^\d{2,}$/.test(sku)) {
      return NextResponse.json({ error: "Enter a valid SKU number." }, { status: 400 });
    }

    const raw = await scrapeSkuRaw(sku);
    return NextResponse.json(parseLiveSku(raw));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to import live SKU." },
      { status: 500 }
    );
  } finally {
    await closeSession();
  }
}
