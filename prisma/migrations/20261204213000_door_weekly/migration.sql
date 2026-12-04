-- CreateTable
CREATE TABLE "WeeklyDoorMetric" (
    "id" TEXT NOT NULL,
    "doorId" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "sellInUsd" INTEGER NOT NULL,
    "stockUnits" INTEGER NOT NULL,

    CONSTRAINT "WeeklyDoorMetric_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WeeklyDoorMetric_doorId_weekStart_idx" ON "WeeklyDoorMetric"("doorId", "weekStart");

-- AddForeignKey
ALTER TABLE "WeeklyDoorMetric" ADD CONSTRAINT "WeeklyDoorMetric_doorId_fkey" FOREIGN KEY ("doorId") REFERENCES "Door"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

