-- Weekly check-ins (odometer + fuel) and the normal consumption of each car version.
CREATE TABLE "FuelEntry" (
    "id" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "odometerKm" INTEGER NOT NULL,
    "liters" DOUBLE PRECISION NOT NULL,
    "amountTnd" DOUBLE PRECISION,
    "priceTnd" DOUBLE PRECISION,
    "fuel" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FuelEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FuelEntry_vehicleId_createdAt_idx" ON "FuelEntry"("vehicleId", "createdAt");

-- AddForeignKey
ALTER TABLE "FuelEntry" ADD CONSTRAINT "FuelEntry_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "FuelNorm" (
    "key" VARCHAR(270) NOT NULL,
    "status" "PlanStatus" NOT NULL DEFAULT 'PENDING',
    "data" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FuelNorm_pkey" PRIMARY KEY ("key")
);
