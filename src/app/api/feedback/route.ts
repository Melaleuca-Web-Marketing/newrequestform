export const runtime = "nodejs";

import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";
import { storeFeedbackScreenshot } from "@/lib/feedbackFiles";

const MAX_SCREENSHOT_SIZE_BYTES = 10 * 1024 * 1024;

function cleanText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanOptionalText(value: FormDataEntryValue | null) {
  const text = cleanText(value);
  return text || null;
}

function getScreenshot(form: FormData) {
  const value = form.get("screenshot");
  return value instanceof File && value.size > 0 ? value : null;
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const message = cleanText(form.get("message"));

    if (!message) {
      return NextResponse.json(
        { error: "Feedback details are required." },
        { status: 400 }
      );
    }

    const screenshot = getScreenshot(form);

    if (screenshot && !screenshot.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Screenshot must be an image file." },
        { status: 400 }
      );
    }

    if (screenshot && screenshot.size > MAX_SCREENSHOT_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Screenshot must be 10 MB or smaller." },
        { status: 400 }
      );
    }

    const storedScreenshot = screenshot
      ? await storeFeedbackScreenshot(screenshot)
      : null;

    const created = await prisma.feedbackSubmission.create({
      data: {
        submitterName: cleanOptionalText(form.get("submitterName")),
        submitterEmail: cleanOptionalText(form.get("submitterEmail")),
        message,
        pageUrl: cleanOptionalText(form.get("pageUrl")),
        userAgent: req.headers.get("user-agent"),
        screenshotFileName: storedScreenshot?.fileName ?? null,
        screenshotMimeType: storedScreenshot?.mimeType ?? null,
        screenshotSizeBytes: storedScreenshot?.sizeBytes ?? null,
        screenshotStoragePath: storedScreenshot?.storagePath ?? null,
      },
      select: { id: true },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("Create feedback submission error:", error);
    return NextResponse.json(
      { error: "Unable to submit feedback." },
      { status: 500 }
    );
  }
}
