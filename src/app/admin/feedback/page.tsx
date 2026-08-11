import { notFound } from "next/navigation";
import { ExternalLink, ImageIcon, MessageSquare } from "lucide-react";
import prisma from "../../../../lib/prisma";
import { Card } from "@/components/ui/card";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";

export const dynamic = "force-dynamic";

type FeedbackRow = {
  id: number;
  createdAt: Date;
  submitterName: string | null;
  submitterEmail: string | null;
  message: string;
  pageUrl: string | null;
  userAgent: string | null;
  screenshotFileName: string | null;
  screenshotMimeType: string | null;
  screenshotSizeBytes: number | null;
};

export default async function FeedbackAdminPage() {
  const access = await getCurrentRequestAccess();
  if (!access.canViewAllRequests) {
    notFound();
  }

  const feedback = await prisma.feedbackSubmission.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      createdAt: true,
      submitterName: true,
      submitterEmail: true,
      message: true,
      pageUrl: true,
      userAgent: true,
      screenshotFileName: true,
      screenshotMimeType: true,
      screenshotSizeBytes: true,
    },
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-lg bg-primaryCol p-2.5 text-white">
          <MessageSquare className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Feedback Submissions</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review recent app feedback and screenshots submitted from the navbar.
          </p>
        </div>
      </div>

      <div className="mb-4 text-sm text-muted-foreground">
        Showing {feedback.length.toLocaleString()} recent submission
        {feedback.length === 1 ? "" : "s"}.
      </div>

      {feedback.length === 0 ? (
        <Card className="px-6 py-8 text-sm text-muted-foreground">
          No feedback has been submitted yet.
        </Card>
      ) : (
        <div className="space-y-4">
          {feedback.map((item) => (
            <FeedbackCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </main>
  );
}

function FeedbackCard({ item }: { item: FeedbackRow }) {
  const submitter = [item.submitterName, item.submitterEmail]
    .filter(Boolean)
    .join(" ");

  return (
    <Card className="px-5 py-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">Feedback #{item.id}</span>
            <span className="text-muted-foreground">
              {formatDateTime(item.createdAt)}
            </span>
          </div>
          <div className="mt-1 text-sm text-muted-foreground">
            {submitter || "Anonymous submitter"}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-sm">
          {item.pageUrl && (
            <a
              href={item.pageUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-medium hover:bg-muted"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Source page
            </a>
          )}
          {item.screenshotFileName && (
            <a
              href={`/api/admin/feedback/${item.id}/screenshot`}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-medium hover:bg-muted"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Screenshot
            </a>
          )}
        </div>
      </div>

      <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{item.message}</p>

      <dl className="mt-4 grid gap-3 text-xs text-muted-foreground md:grid-cols-2">
        <Detail label="Page URL" value={item.pageUrl} />
        <Detail
          label="Screenshot"
          value={
            item.screenshotFileName
              ? `${item.screenshotFileName} (${formatBytes(item.screenshotSizeBytes)})`
              : null
          }
        />
        <Detail label="MIME type" value={item.screenshotMimeType} />
        <Detail label="User agent" value={item.userAgent} />
      </dl>
    </Card>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0 rounded-md border bg-muted/20 px-3 py-2">
      <dt className="font-semibold uppercase tracking-wide">{label}</dt>
      <dd className="mt-1 break-words text-foreground">{value || "Not provided"}</dd>
    </div>
  );
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

function formatBytes(value: number | null) {
  if (!value) return "0 B";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
