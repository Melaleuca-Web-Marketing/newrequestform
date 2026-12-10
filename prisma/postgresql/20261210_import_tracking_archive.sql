-- Production PostgreSQL counterpart of the two December SQLite migrations.
-- Apply once to the approved production database after backup and review.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "ImportTracking"
  ADD COLUMN "translationJson" TEXT NOT NULL DEFAULT '';

CREATE TABLE "ImportFileArchive" (
  "fileHash" TEXT NOT NULL PRIMARY KEY,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT NOT NULL DEFAULT '',
  "webUrl" TEXT NOT NULL DEFAULT '',
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

COMMIT;
