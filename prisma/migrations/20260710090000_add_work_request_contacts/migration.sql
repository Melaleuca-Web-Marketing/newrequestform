-- Add normalized owner email and request-level contact access.
ALTER TABLE "WorkRequest" ADD COLUMN "requesterEmailNormalized" TEXT;

UPDATE "WorkRequest"
SET "requesterEmailNormalized" = lower(trim("requesterEmail"))
WHERE "requesterEmail" IS NOT NULL AND trim("requesterEmail") <> '';

CREATE TABLE "WorkRequestContact" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "workRequestId" INTEGER NOT NULL,
  "name" TEXT,
  "email" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkRequestContact_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkRequestContact_workRequestId_email_key" ON "WorkRequestContact"("workRequestId", "email");
CREATE INDEX "WorkRequestContact_email_idx" ON "WorkRequestContact"("email");
CREATE INDEX "WorkRequestContact_workRequestId_idx" ON "WorkRequestContact"("workRequestId");
CREATE INDEX "WorkRequest_requesterEmailNormalized_idx" ON "WorkRequest"("requesterEmailNormalized");
