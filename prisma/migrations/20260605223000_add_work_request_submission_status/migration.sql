-- AlterTable
ALTER TABLE "WorkRequest" ADD COLUMN "submissionStatus" TEXT NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "WorkRequest" ADD COLUMN "submittedAt" DATETIME;
ALTER TABLE "WorkRequest" ADD COLUMN "submissionError" TEXT;
ALTER TABLE "WorkRequest" ADD COLUMN "powerAutomateRunId" TEXT;
ALTER TABLE "WorkRequest" ADD COLUMN "adoWorkRequestId" TEXT;
ALTER TABLE "WorkRequest" ADD COLUMN "adoWorkRequestUrl" TEXT;

-- CreateIndex
CREATE INDEX "WorkRequest_submissionStatus_idx" ON "WorkRequest"("submissionStatus");
