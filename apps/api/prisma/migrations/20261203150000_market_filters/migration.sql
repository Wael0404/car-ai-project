-- AlterTable
ALTER TABLE "CarListing" ADD COLUMN     "carFuel" VARCHAR(12),
ADD COLUMN     "carGearbox" VARCHAR(12),
ADD COLUMN     "carMake" VARCHAR(60),
ADD COLUMN     "carModel" VARCHAR(80),
ADD COLUMN     "carYear" INTEGER;

-- CreateIndex
CREATE INDEX "CarListing_status_priceTnd_idx" ON "CarListing"("status", "priceTnd");
