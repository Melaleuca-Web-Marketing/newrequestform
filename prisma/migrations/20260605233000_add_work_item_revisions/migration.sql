CREATE TABLE "WorkItemRevision" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshotJson" TEXT NOT NULL,
    "changeReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByName" TEXT,
    "createdByEmail" TEXT,
    CONSTRAINT "WorkItemRevision_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkItemRevision_entityType_entityId_version_key" ON "WorkItemRevision"("entityType", "entityId", "version");

CREATE INDEX "WorkItemRevision_workRequestId_createdAt_idx" ON "WorkItemRevision"("workRequestId", "createdAt");

CREATE INDEX "WorkItemRevision_entityType_entityId_idx" ON "WorkItemRevision"("entityType", "entityId");
