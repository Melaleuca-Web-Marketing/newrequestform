CREATE TABLE "ImportBatch" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "profile" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT '',
  "sprintMonth" TEXT,
  "uploadedBy" TEXT NOT NULL DEFAULT '',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ImportRow" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "batchId" INTEGER NOT NULL,
  "sourceFile" TEXT NOT NULL,
  "sourceFolder" TEXT NOT NULL DEFAULT '',
  "sourceModifiedAt" DATETIME,
  "fileHash" TEXT NOT NULL,
  "storagePath" TEXT,
  "entityType" TEXT NOT NULL,
  "entityKey" TEXT NOT NULL,
  "sprintMonth" TEXT NOT NULL DEFAULT '',
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'STAGED',
  "markets" TEXT NOT NULL DEFAULT '',
  "launchDate" TEXT,
  "parsedJson" TEXT NOT NULL,
  "issuesJson" TEXT NOT NULL DEFAULT '[]',
  "changesJson" TEXT NOT NULL DEFAULT '[]',
  "errorCount" INTEGER NOT NULL DEFAULT 0,
  "warningCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ImportRow_batchId_idx" ON "ImportRow"("batchId");
CREATE INDEX "ImportRow_status_idx" ON "ImportRow"("status");
CREATE INDEX "ImportRow_fileHash_idx" ON "ImportRow"("fileHash");
CREATE UNIQUE INDEX "ImportRow_entityType_entityKey_sprintMonth_version_key" ON "ImportRow"("entityType", "entityKey", "sprintMonth", "version");
