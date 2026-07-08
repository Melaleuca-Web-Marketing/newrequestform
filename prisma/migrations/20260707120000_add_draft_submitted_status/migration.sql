-- SQLite stores Prisma enums as TEXT, so the DRAFT_SUBMITTED
-- WorkRequestSubmissionStatus value does not require a table rebuild.
ALTER TABLE "WorkRequest" ADD COLUMN "draftSubmittedAt" DATETIME;
