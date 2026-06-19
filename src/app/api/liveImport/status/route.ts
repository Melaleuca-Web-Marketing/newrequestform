import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/liveImport/browser";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ authenticated: await isAuthenticated() });
  } catch (error) {
    return NextResponse.json(
      { authenticated: false, error: error instanceof Error ? error.message : "Unable to check login status." },
      { status: 200 }
    );
  }
}

