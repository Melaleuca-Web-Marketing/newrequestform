import { createReadStream } from "node:fs";
import { NextResponse } from "next/server";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { attachmentHeader, readOriginal } from "@/lib/import/original.server";

export const runtime = "nodejs";

const MESSAGES = {
  "not-found": ["Import row not found.", 404],
  "no-copy": ["No copy of this file was kept.", 404],
  invalid: ["The stored file location is not valid.", 422],
  missing: ["The stored copy is no longer on the server.", 410],
} as const;

/** Download the file an import row came from, exactly as it was uploaded. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) return NextResponse.json({ error: "Content Admin access is required." }, { status: 403 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid import row." }, { status: 400 });

  const file = await readOriginal(id);
  if (!file.ok) {
    const [error, status] = MESSAGES[file.reason];
    return NextResponse.json({ error }, { status });
  }

  const stream = createReadStream(file.path);
  const body = new ReadableStream({
    start(controller) {
      stream.on("data", (chunk) => controller.enqueue(chunk));
      stream.on("end", () => controller.close());
      stream.on("error", (error) => controller.error(error));
    },
    cancel() {
      stream.destroy();
    },
  });
  return new NextResponse(body, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": attachmentHeader(file.fileName),
      "Content-Length": String(file.size),
      // A request document can name unreleased products: keep it out of shared caches, and never let a browser guess it is a page.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
