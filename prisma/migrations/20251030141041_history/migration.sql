/*
  Warnings:

  - The primary key for the `ProductAccessory` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `id` on the `ProductAccessory` table. All the data in the column will be lost.
  - The primary key for the `ProductAccessoryHistory` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `id` on the `ProductAccessoryHistory` table. All the data in the column will be lost.
  - You are about to drop the column `openStockHistoryId` on the `ProductAccessoryHistory` table. All the data in the column will be lost.
  - The primary key for the `ProductRecommendationHistory` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `id` on the `ProductRecommendationHistory` table. All the data in the column will be lost.
  - You are about to drop the column `openStockHistoryId` on the `ProductRecommendationHistory` table. All the data in the column will be lost.
  - Added the required column `skuId` to the `ProductAccessoryHistory` table without a default value. This is not possible if the table is not empty.
  - Added the required column `skuId` to the `ProductRecommendationHistory` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ProductAccessory" (
    "skuId" INTEGER NOT NULL,
    "accessorySku" TEXT NOT NULL,

    PRIMARY KEY ("skuId", "accessorySku"),
    CONSTRAINT "ProductAccessory_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStock" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ProductAccessory" ("accessorySku", "skuId") SELECT "accessorySku", "skuId" FROM "ProductAccessory";
DROP TABLE "ProductAccessory";
ALTER TABLE "new_ProductAccessory" RENAME TO "ProductAccessory";
CREATE TABLE "new_ProductAccessoryHistory" (
    "skuId" INTEGER NOT NULL,
    "accessorySku" TEXT NOT NULL,

    PRIMARY KEY ("skuId", "accessorySku"),
    CONSTRAINT "ProductAccessoryHistory_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStockHistory" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ProductAccessoryHistory" ("accessorySku") SELECT "accessorySku" FROM "ProductAccessoryHistory";
DROP TABLE "ProductAccessoryHistory";
ALTER TABLE "new_ProductAccessoryHistory" RENAME TO "ProductAccessoryHistory";
CREATE TABLE "new_ProductRecommendationHistory" (
    "skuId" INTEGER NOT NULL,
    "recommendedSku" TEXT NOT NULL,

    PRIMARY KEY ("skuId", "recommendedSku"),
    CONSTRAINT "ProductRecommendationHistory_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStockHistory" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ProductRecommendationHistory" ("recommendedSku") SELECT "recommendedSku" FROM "ProductRecommendationHistory";
DROP TABLE "ProductRecommendationHistory";
ALTER TABLE "new_ProductRecommendationHistory" RENAME TO "ProductRecommendationHistory";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
