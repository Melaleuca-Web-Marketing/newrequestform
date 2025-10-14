-- CreateTable
CREATE TABLE "WorkRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "dueDate" DATETIME,
    "notes" TEXT
);

-- CreateTable
CREATE TABLE "WorkRequestItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workRequestId" INTEGER NOT NULL,
    CONSTRAINT "WorkRequestItem_workRequestId_fkey" FOREIGN KEY ("workRequestId") REFERENCES "WorkRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OpenStock" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku" TEXT NOT NULL,
    "stamp" TEXT,
    "offSaleMessage" TEXT,
    "isPdpRequested" BOOLEAN NOT NULL DEFAULT false,
    "pdpWorkRequest" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "statusChangedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "workRequestItemId" INTEGER,
    "deletedAt" DATETIME,
    "notes" TEXT,
    CONSTRAINT "OpenStock_workRequestItemId_fkey" FOREIGN KEY ("workRequestItemId") REFERENCES "WorkRequestItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OpenStockCultureContext" (
    "productName" TEXT NOT NULL,
    "culture" TEXT NOT NULL,
    "shortDescription" TEXT,
    "longDescription" TEXT,
    "savingsAmount" DECIMAL NOT NULL,
    "onSaleDate" DATETIME,
    "offSaleDate" DATETIME,
    "skuId" INTEGER NOT NULL,

    PRIMARY KEY ("skuId", "culture"),
    CONSTRAINT "OpenStockCultureContext_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStock" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OpenStockHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "openStockSKUId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "shortDescription" TEXT,
    "longDescription" TEXT,
    "stamp" TEXT,
    "offSaleMessage" TEXT,
    "isPdpRequested" BOOLEAN NOT NULL DEFAULT false,
    "pdpWorkRequest" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "updatedBy" TEXT,
    "changeReason" TEXT,
    CONSTRAINT "OpenStockHistory_openStockSKUId_fkey" FOREIGN KEY ("openStockSKUId") REFERENCES "OpenStock" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OpenStockCultureContextHistory" (
    "productName" TEXT NOT NULL,
    "culture" TEXT NOT NULL,
    "shortDescription" TEXT,
    "longDescription" TEXT,
    "savingsAmount" DECIMAL NOT NULL,
    "onSaleDate" DATETIME,
    "offSaleDate" DATETIME,
    "skuId" INTEGER NOT NULL,

    PRIMARY KEY ("skuId", "culture"),
    CONSTRAINT "OpenStockCultureContextHistory_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStockHistory" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProductAccessory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "skuId" INTEGER NOT NULL,
    "accessorySku" TEXT NOT NULL,
    CONSTRAINT "ProductAccessory_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStock" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProductAccessoryHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "openStockHistoryId" INTEGER NOT NULL,
    "accessorySku" TEXT NOT NULL,
    CONSTRAINT "ProductAccessoryHistory_openStockHistoryId_fkey" FOREIGN KEY ("openStockHistoryId") REFERENCES "OpenStockHistory" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProductRecommendation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "skuId" INTEGER NOT NULL,
    "recommendedSku" TEXT NOT NULL,
    CONSTRAINT "ProductRecommendation_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStock" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProductRecommendationHistory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "openStockHistoryId" INTEGER NOT NULL,
    "recommendedSku" TEXT NOT NULL,
    CONSTRAINT "ProductRecommendationHistory_openStockHistoryId_fkey" FOREIGN KEY ("openStockHistoryId") REFERENCES "OpenStockHistory" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "WorkRequest_dueDate_idx" ON "WorkRequest"("dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "OpenStock_workRequestItemId_key" ON "OpenStock"("workRequestItemId");

-- CreateIndex
CREATE INDEX "OpenStock_sku_idx" ON "OpenStock"("sku");

-- CreateIndex
CREATE INDEX "OpenStock_status_idx" ON "OpenStock"("status");

-- CreateIndex
CREATE UNIQUE INDEX "OpenStockHistory_openStockSKUId_version_key" ON "OpenStockHistory"("openStockSKUId", "version");
