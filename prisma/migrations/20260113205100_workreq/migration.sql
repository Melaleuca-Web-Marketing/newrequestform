/*
  Warnings:

  - You are about to drop the column `adoRequest` on the `WorkRequest` table. All the data in the column will be lost.
  - You are about to drop the column `dueDate` on the `WorkRequest` table. All the data in the column will be lost.
  - You are about to drop the column `userStory` on the `WorkRequest` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_WorkRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "mandatoryDate" DATETIME,
    "notes" TEXT,
    "channel" TEXT,
    "country" TEXT,
    "status" TEXT DEFAULT 'NEW'
);
INSERT INTO "new_WorkRequest" ("createdAt", "id", "notes", "requesterEmail", "requesterName", "updatedAt") SELECT "createdAt", "id", "notes", "requesterEmail", "requesterName", "updatedAt" FROM "WorkRequest";
DROP TABLE "WorkRequest";
ALTER TABLE "new_WorkRequest" RENAME TO "WorkRequest";
CREATE INDEX "WorkRequest_mandatoryDate_idx" ON "WorkRequest"("mandatoryDate");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
