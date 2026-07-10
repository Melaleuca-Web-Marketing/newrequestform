CREATE TABLE "FeedbackSubmission" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitterName" TEXT,
    "submitterEmail" TEXT,
    "message" TEXT NOT NULL,
    "pageUrl" TEXT,
    "userAgent" TEXT,
    "screenshotFileName" TEXT,
    "screenshotMimeType" TEXT,
    "screenshotSizeBytes" INTEGER,
    "screenshotStoragePath" TEXT
);

CREATE INDEX "FeedbackSubmission_createdAt_idx" ON "FeedbackSubmission"("createdAt");
CREATE INDEX "FeedbackSubmission_submitterEmail_idx" ON "FeedbackSubmission"("submitterEmail");
