-- CreateTable
CREATE TABLE "WorkRequestActivity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorName" TEXT,
    "actorEmail" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metadataJson" TEXT,
    CONSTRAINT "WorkRequestActivity_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "WorkRequestActivity_workRequestId_createdAt_idx" ON "WorkRequestActivity"("workRequestId", "createdAt");

-- CreateIndex
CREATE INDEX "WorkRequestActivity_entityType_entityId_idx" ON "WorkRequestActivity"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "WorkRequestActivity_action_idx" ON "WorkRequestActivity"("action");
