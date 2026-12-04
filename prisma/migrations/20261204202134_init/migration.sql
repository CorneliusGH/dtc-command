-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Region" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "wave" INTEGER NOT NULL,
    "leadId" TEXT,

    CONSTRAINT "Region_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Door" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "wave" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "partnerSince" INTEGER NOT NULL,
    "annualSellIn" INTEGER NOT NULL,
    "stockUnits" INTEGER NOT NULL,
    "stockValue" INTEGER NOT NULL,
    "buybackUnits" INTEGER NOT NULL DEFAULT 0,
    "noticeDate" TIMESTAMP(3),
    "exitDate" TIMESTAMP(3),
    "clientsKnown" INTEGER NOT NULL,
    "clientsMigrated" INTEGER NOT NULL,
    "clientsConsented" INTEGER NOT NULL,
    "watchIdActivations" INTEGER NOT NULL,
    "trainedStaff" INTEGER NOT NULL,
    "displayScore" INTEGER NOT NULL,
    "dsoDays" INTEGER NOT NULL,
    "accountExecId" TEXT,

    CONSTRAINT "Door_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Staff" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legacyRole" TEXT NOT NULL,
    "newRole" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "homeCity" TEXT NOT NULL,
    "tenureYears" INTEGER NOT NULL,
    "stage" TEXT NOT NULL,
    "readiness" INTEGER NOT NULL,
    "adoptionPct" INTEGER NOT NULL,
    "academyPct" INTEGER NOT NULL,
    "attritionRisk" TEXT NOT NULL,
    "legacyQuota" INTEGER NOT NULL,
    "legacyAttain" INTEGER NOT NULL,
    "targetQtd" INTEGER NOT NULL,
    "bookSize" INTEGER NOT NULL,
    "persona" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "ref" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceUsd" INTEGER NOT NULL,
    "dtcStock" INTEGER NOT NULL,
    "inTransit" INTEGER NOT NULL,
    "waitlist" INTEGER NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("ref")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "originDoorId" TEXT,
    "advisorId" TEXT,
    "segment" TEXT NOT NULL,
    "consent" TEXT NOT NULL,
    "watchIdScanned" BOOLEAN NOT NULL,
    "lifetimeValue" INTEGER NOT NULL,
    "watchesOwned" INTEGER NOT NULL,
    "firstPurchase" TIMESTAMP(3) NOT NULL,
    "lastPurchase" TIMESTAMP(3) NOT NULL,
    "lastContact" TIMESTAMP(3),
    "serviceDue" TIMESTAMP(3),
    "waitlistRef" TEXT,
    "status" TEXT NOT NULL,
    "channelPref" TEXT NOT NULL,
    "propensity" INTEGER NOT NULL,
    "nextBestAction" TEXT NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ownership" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "productRef" TEXT NOT NULL,
    "serialTail" TEXT NOT NULL,
    "purchasedAt" TIMESTAMP(3) NOT NULL,
    "doorId" TEXT,
    "channel" TEXT NOT NULL,
    "priceUsd" INTEGER NOT NULL,
    "lastService" TIMESTAMP(3),

    CONSTRAINT "Ownership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "placedAt" TIMESTAMP(3) NOT NULL,
    "channel" TEXT NOT NULL,
    "clientId" TEXT,
    "regionId" TEXT NOT NULL,
    "advisorId" TEXT,
    "attribution" TEXT NOT NULL,
    "productRef" TEXT NOT NULL,
    "netUsd" INTEGER NOT NULL,
    "marginPct" INTEGER NOT NULL,
    "fulfilledFrom" TEXT NOT NULL,
    "daysToShip" INTEGER NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "staffId" TEXT NOT NULL,
    "clientId" TEXT,
    "doorId" TEXT,
    "type" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "note" TEXT NOT NULL,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyStaffMetric" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "sellInUsd" INTEGER NOT NULL,
    "doorVisits" INTEGER NOT NULL,
    "attributedUsd" INTEGER NOT NULL,
    "outreach" INTEGER NOT NULL,
    "consultsBooked" INTEGER NOT NULL,
    "consultsHeld" INTEGER NOT NULL,
    "conversions" INTEGER NOT NULL,
    "readiness" INTEGER NOT NULL,

    CONSTRAINT "WeeklyStaffMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyRegionMetric" (
    "id" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "sellInUsd" INTEGER NOT NULL,
    "sellThroughUnits" INTEGER NOT NULL,
    "channelStockUnits" INTEGER NOT NULL,
    "activeDoors" INTEGER NOT NULL,
    "dtcEcomUsd" INTEGER NOT NULL,
    "dtcAssistedUsd" INTEGER NOT NULL,
    "boutiqueUsd" INTEGER NOT NULL,
    "sessions" INTEGER NOT NULL,
    "orders" INTEGER NOT NULL,
    "newClients" INTEGER NOT NULL,
    "marketingUsd" INTEGER NOT NULL,
    "watchIdScans" INTEGER NOT NULL,
    "consentCaptures" INTEGER NOT NULL,

    CONSTRAINT "WeeklyRegionMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentProposal" (
    "id" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "regionId" TEXT,
    "staffId" TEXT,
    "clientId" TEXT,
    "doorId" TEXT,
    "impactUsd" INTEGER,
    "confidence" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "note" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "detail" JSONB NOT NULL,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "WeeklyStaffMetric_staffId_weekStart_idx" ON "WeeklyStaffMetric"("staffId", "weekStart");

-- CreateIndex
CREATE INDEX "WeeklyRegionMetric_regionId_weekStart_idx" ON "WeeklyRegionMetric"("regionId", "weekStart");

-- AddForeignKey
ALTER TABLE "Door" ADD CONSTRAINT "Door_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_originDoorId_fkey" FOREIGN KEY ("originDoorId") REFERENCES "Door"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_advisorId_fkey" FOREIGN KEY ("advisorId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ownership" ADD CONSTRAINT "Ownership_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyStaffMetric" ADD CONSTRAINT "WeeklyStaffMetric_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyRegionMetric" ADD CONSTRAINT "WeeklyRegionMetric_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
