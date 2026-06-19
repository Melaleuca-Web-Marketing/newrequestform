import { NextResponse } from "next/server";
import { closeSession, loginWithCredentials } from "@/lib/liveImport/browser";
import { scrapeGrowLiveBaseline } from "@/lib/liveImport/grow";

export async function POST(request: Request) {
  let body: { username?: string; password?: string };

  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const username = body.username?.trim() || process.env.MELALEUCA_IMPORT_USERNAME?.trim();
  const password = body.password || process.env.MELALEUCA_IMPORT_PASSWORD || "";

  if (!username || !password) {
    return NextResponse.json(
      { error: "Username and password are required to pull the live GROW baseline." },
      { status: 400 }
    );
  }

  try {
    await loginWithCredentials({ username, password });
    const result = await scrapeGrowLiveBaseline();
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to pull the live GROW baseline.",
      },
      { status: 500 }
    );
  } finally {
    await closeSession();
  }
}
