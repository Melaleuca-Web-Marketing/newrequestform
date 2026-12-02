CREATE TABLE "ContentSkuTracking" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "openStockId" INTEGER NOT NULL,
  "sprintMonth" TEXT,
  "owner" TEXT NOT NULL DEFAULT '',
  "cmsStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "cmsUrl" TEXT NOT NULL DEFAULT '',
  "translationStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "translationUrl" TEXT NOT NULL DEFAULT '',
  "testingStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
  "testUrl" TEXT NOT NULL DEFAULT '',
  "blocker" TEXT NOT NULL DEFAULT '',
  "notes" TEXT NOT NULL DEFAULT '',
  "validationJson" TEXT,
  "validatedSourceAt" DATETIME,
  "version" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ContentSkuTracking_openStockId_fkey" FOREIGN KEY ("openStockId") REFERENCES "OpenStock" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ContentSkuTracking_openStockId_key" ON "ContentSkuTracking"("openStockId");
CREATE INDEX "ContentSkuTracking_sprintMonth_owner_idx" ON "ContentSkuTracking"("sprintMonth", "owner");
