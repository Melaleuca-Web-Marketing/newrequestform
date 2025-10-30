/*
  Warnings:

  - You are about to drop the column `isPdpRequested` on the `OpenStock` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "OpenStockCultureContextHistory" ADD COLUMN "unitOfMeasureTitle" TEXT;
ALTER TABLE "OpenStockCultureContextHistory" ADD COLUMN "unitOfMeasureValue" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_OpenStock" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku" TEXT NOT NULL,
    "stamp" TEXT,
    "offSaleMessage" TEXT,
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
INSERT INTO "new_OpenStock" ("createdAt", "deletedAt", "id", "notes", "offSaleMessage", "pdpWorkRequest", "sku", "stamp", "status", "statusChangedAt", "updatedAt", "workRequestItemId") SELECT "createdAt", "deletedAt", "id", "notes", "offSaleMessage", "pdpWorkRequest", "sku", "stamp", "status", "statusChangedAt", "updatedAt", "workRequestItemId" FROM "OpenStock";
DROP TABLE "OpenStock";
ALTER TABLE "new_OpenStock" RENAME TO "OpenStock";
CREATE UNIQUE INDEX "OpenStock_workRequestItemId_key" ON "OpenStock"("workRequestItemId");
CREATE INDEX "OpenStock_sku_idx" ON "OpenStock"("sku");
CREATE INDEX "OpenStock_status_idx" ON "OpenStock"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
