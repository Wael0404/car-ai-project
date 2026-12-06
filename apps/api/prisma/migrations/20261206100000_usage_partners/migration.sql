-- CreateTable
CREATE TABLE "AiUsage" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "task" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "calls" INTEGER NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "searches" INTEGER NOT NULL,
    "costUsd" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerGarage" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "name" TEXT NOT NULL,
    "contactName" TEXT,
    "phone" TEXT NOT NULL,
    "whatsapp" TEXT,
    "city" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lon" DOUBLE PRECISION,
    "services" TEXT[],
    "offer" TEXT NOT NULL,
    "hours" TEXT,
    "description" TEXT,
    "applicantId" UUID,
    "adminNote" TEXT,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "PartnerGarage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GarageLead" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "garageId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "day" TEXT NOT NULL,

    CONSTRAINT "GarageLead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiUsage_createdAt_idx" ON "AiUsage"("createdAt");

-- CreateIndex
CREATE INDEX "PartnerGarage_status_idx" ON "PartnerGarage"("status");

-- CreateIndex
CREATE INDEX "GarageLead_garageId_createdAt_idx" ON "GarageLead"("garageId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GarageLead_garageId_userId_kind_day_key" ON "GarageLead"("garageId", "userId", "kind", "day");

-- AddForeignKey
ALTER TABLE "GarageLead" ADD CONSTRAINT "GarageLead_garageId_fkey" FOREIGN KEY ("garageId") REFERENCES "PartnerGarage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

