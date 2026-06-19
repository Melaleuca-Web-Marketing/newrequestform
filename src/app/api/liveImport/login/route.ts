import { NextResponse } from "next/server";
import { closeSession, loginWithCredentials } from "@/lib/liveImport/browser";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 400 }
      );
    }

    await loginWithCredentials({ username, password });
    return NextResponse.json({ ok: true, authenticated: true });
  } catch (error) {
    await closeSession();
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to sign in to Melaleuca." },
      { status: 500 }
    );
  }
}
