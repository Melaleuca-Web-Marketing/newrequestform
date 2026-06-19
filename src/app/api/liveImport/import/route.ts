import { NextResponse } from "next/server";
import { closeSession, loginWithCredentials, scrapeSkuRaw } from "@/lib/liveImport/browser";
import { parseLiveSku } from "@/lib/liveImport/parseSku";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const sku = String(body?.sku ?? "").trim();
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!/^\d{2,}$/.test(sku)) {
      return NextResponse.json({ error: "Enter a valid SKU number." }, { status: 400 });
    }

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required for one-pass import." },
        { status: 400 }
      );
    }

    await loginWithCredentials({ username, password });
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
