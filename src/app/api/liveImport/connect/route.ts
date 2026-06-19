import { NextResponse } from "next/server";
import { closeSession, openLogin } from "@/lib/liveImport/browser";

export const runtime = "nodejs";

export async function POST() {
  try {
    await openLogin();
    return NextResponse.json({ ok: true });
  } catch (error) {
    await closeSession();
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to open Melaleuca login." },
      { status: 500 }
    );
  }
}
