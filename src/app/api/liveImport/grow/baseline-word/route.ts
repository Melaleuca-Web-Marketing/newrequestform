import { closeSession, loginWithCredentials } from "@/lib/liveImport/browser";
import { scrapeGrowLiveBaseline } from "@/lib/liveImport/grow";
import { buildGrowBaselineWordDocument } from "@/lib/grow/wordBaselineExport";

function fileNameStamp() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
}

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
    return Response.json(
      { error: "Username and password are required to download the live GROW baseline." },
      { status: 400 }
    );
  }

  try {
    await loginWithCredentials({ username, password });
    const result = await scrapeGrowLiveBaseline();
    const buffer = await buildGrowBaselineWordDocument(result);
    return new Response(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="grow-live-baseline-${fileNameStamp()}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to download the live GROW baseline Word template.",
      },
      { status: 500 }
    );
  } finally {
    await closeSession();
  }
}
