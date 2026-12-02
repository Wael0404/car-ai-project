-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'SOLD');

-- CreateEnum
CREATE TYPE "AgentStep" AS ENUM ('NONE', 'PENDING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "CarListing" (
    "id" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "mileageKm" INTEGER,
    "condition" VARCHAR(20),
    "city" VARCHAR(40),
    "extras" VARCHAR(300),
    "estimateStatus" "AgentStep" NOT NULL DEFAULT 'NONE',
    "estimate" JSONB,
    "estimateError" TEXT,
    "estimatedAt" TIMESTAMP(3),
    "adStatus" "AgentStep" NOT NULL DEFAULT 'NONE',
    "adError" TEXT,
    "title" VARCHAR(100),
    "description" TEXT,
    "highlights" JSONB,
    "photoTips" JSONB,
    "priceTnd" INTEGER,
    "phone" VARCHAR(16),
    "views" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "soldAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingPhoto" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "slot" VARCHAR(20) NOT NULL,
    "file" VARCHAR(200) NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CarListing_vehicleId_key" ON "CarListing"("vehicleId");

-- CreateIndex
CREATE INDEX "CarListing_status_publishedAt_idx" ON "CarListing"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "CarListing_userId_idx" ON "CarListing"("userId");

-- CreateIndex
CREATE INDEX "ListingPhoto_listingId_idx" ON "ListingPhoto"("listingId");

-- AddForeignKey
ALTER TABLE "CarListing" ADD CONSTRAINT "CarListing_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarListing" ADD CONSTRAINT "CarListing_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingPhoto" ADD CONSTRAINT "ListingPhoto_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "CarListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

