CREATE TABLE "WorkRequestRevisionSync" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "revisionId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_AUTOMATION',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "syncedAt" DATETIME,
    "error" TEXT,
    "powerAutomateRunId" TEXT,
    "adoWorkRequestId" TEXT,
    CONSTRAINT "WorkRequestRevisionSync_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkRequestRevisionSync_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "WorkItemRevision" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkRequestRevisionSync_revisionId_key" ON "WorkRequestRevisionSync"("revisionId");

CREATE INDEX "WorkRequestRevisionSync_workRequestId_status_idx" ON "WorkRequestRevisionSync"("workRequestId", "status");

CREATE INDEX "WorkRequestRevisionSync_createdAt_idx" ON "WorkRequestRevisionSync"("createdAt");
