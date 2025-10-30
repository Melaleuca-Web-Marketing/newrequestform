/*
  Warnings:

  - The primary key for the `ProductRecommendation` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `id` on the `ProductRecommendation` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ProductRecommendation" (
    "skuId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "recommendedSku" TEXT NOT NULL,
    CONSTRAINT "ProductRecommendation_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "OpenStock" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ProductRecommendation" ("recommendedSku", "skuId") SELECT "recommendedSku", "skuId" FROM "ProductRecommendation";
DROP TABLE "ProductRecommendation";
ALTER TABLE "new_ProductRecommendation" RENAME TO "ProductRecommendation";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
