-- CreateTable
CREATE TABLE "GeneralWebRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "detailsHtml" TEXT,
    "imagePaths" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GeneralWebRequest_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GeneralWebRequestAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "generalWebRequestId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GeneralWebRequestAttachment_generalWebRequestId_fkey" FOREIGN KEY ("generalWebRequestId") REFERENCES "GeneralWebRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "GeneralWebRequest_workRequestId_idx" ON "GeneralWebRequest"("workRequestId");

-- CreateIndex
CREATE INDEX "GeneralWebRequest_createdAt_idx" ON "GeneralWebRequest"("createdAt");

-- CreateIndex
CREATE INDEX "GeneralWebRequestAttachment_generalWebRequestId_idx" ON "GeneralWebRequestAttachment"("generalWebRequestId");

-- CreateIndex
CREATE INDEX "GeneralWebRequestAttachment_uploadedAt_idx" ON "GeneralWebRequestAttachment"("uploadedAt");
