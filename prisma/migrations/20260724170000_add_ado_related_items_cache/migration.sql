CREATE TABLE "WorkRequestAdoRelatedItemsCache" (
    "workRequestId" INTEGER NOT NULL PRIMARY KEY,
    "payloadJson" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,
    "powerAutomateRunId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkRequestAdoRelatedItemsCache_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "WorkRequestAdoRelatedItemsCache_fetchedAt_idx" ON "WorkRequestAdoRelatedItemsCache"("fetchedAt");
