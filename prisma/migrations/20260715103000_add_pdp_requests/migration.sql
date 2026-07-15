CREATE TABLE "PdpRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "sku" TEXT,
    "productName" TEXT,
    "requestType" TEXT,
    "markets" TEXT,
    "cultures" TEXT,
    "existingPdpUrl" TEXT,
    "referenceUrl" TEXT,
    "designLink" TEXT,
    "useSameAsUs" BOOLEAN NOT NULL DEFAULT false,
    "componentChecklist" TEXT,
    "pageSectionsHtml" TEXT,
    "assetInstructions" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PdpRequest_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "PdpRequestAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pdpRequestId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PdpRequestAttachment_pdpRequestId_fkey" FOREIGN KEY ("pdpRequestId") REFERENCES "PdpRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "PdpRequest_workRequestId_idx" ON "PdpRequest"("workRequestId");

CREATE INDEX "PdpRequest_createdAt_idx" ON "PdpRequest"("createdAt");

CREATE INDEX "PdpRequest_sku_idx" ON "PdpRequest"("sku");

CREATE INDEX "PdpRequestAttachment_pdpRequestId_idx" ON "PdpRequestAttachment"("pdpRequestId");

CREATE INDEX "PdpRequestAttachment_uploadedAt_idx" ON "PdpRequestAttachment"("uploadedAt");
