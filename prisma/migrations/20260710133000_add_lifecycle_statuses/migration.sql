ALTER TABLE "WorkRequest" ADD COLUMN "requestStatus" TEXT NOT NULL DEFAULT 'NEW';
ALTER TABLE "WorkRequest" ADD COLUMN "requestStatusReason" TEXT;
ALTER TABLE "WorkRequest" ADD COLUMN "requestStatusChangedAt" DATETIME;

CREATE INDEX "WorkRequest_requestStatus_idx" ON "WorkRequest"("requestStatus");

CREATE TABLE "WorkItemStatus" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "statusReason" TEXT,
    "statusChangedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WorkItemStatus_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "WorkItemStatus_entityType_entityId_key" ON "WorkItemStatus"("entityType", "entityId");
CREATE INDEX "WorkItemStatus_workRequestId_status_idx" ON "WorkItemStatus"("workRequestId", "status");
CREATE INDEX "WorkItemStatus_entityType_entityId_idx" ON "WorkItemStatus"("entityType", "entityId");
