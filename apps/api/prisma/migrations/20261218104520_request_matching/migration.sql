-- AlterTable
ALTER TABLE "BloodRequest" ADD COLUMN     "matchedDonors" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "searchRadiusKm" INTEGER;

-- CreateTable
CREATE TABLE "RequestMatch" (
    "requestId" TEXT NOT NULL,
    "donorId" TEXT NOT NULL,
    "distanceKm" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestMatch_pkey" PRIMARY KEY ("requestId","donorId")
);

-- CreateIndex
CREATE INDEX "RequestMatch_donorId_createdAt_idx" ON "RequestMatch"("donorId", "createdAt");

-- CreateIndex
CREATE INDEX "BloodRequest_requesterId_createdAt_idx" ON "BloodRequest"("requesterId", "createdAt");

-- CreateIndex
CREATE INDEX "Pledge_requestId_status_idx" ON "Pledge"("requestId", "status");

-- AddForeignKey
ALTER TABLE "RequestMatch" ADD CONSTRAINT "RequestMatch_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BloodRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestMatch" ADD CONSTRAINT "RequestMatch_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "DonorProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
