CREATE TABLE "ImportTracking" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "entityType" TEXT NOT NULL,
  "entityKey" TEXT NOT NULL,
  "sprintMonth" TEXT NOT NULL DEFAULT '',
  "owner" TEXT NOT NULL DEFAULT '',
  "cmsStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "cmsUrl" TEXT NOT NULL DEFAULT '',
  "translationStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "translationUrl" TEXT NOT NULL DEFAULT '',
  "testingStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "testUrl" TEXT NOT NULL DEFAULT '',
  "blocker" TEXT NOT NULL DEFAULT '',
  "notes" TEXT NOT NULL DEFAULT '',
  "buildDetailsJson" TEXT NOT NULL DEFAULT '{}',
  "checkoffsJson" TEXT NOT NULL DEFAULT '{}',
  "version" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE INDEX "ImportTracking_sprintMonth_owner_idx" ON "ImportTracking"("sprintMonth", "owner");
CREATE UNIQUE INDEX "ImportTracking_entityType_entityKey_sprintMonth_key" ON "ImportTracking"("entityType", "entityKey", "sprintMonth");
