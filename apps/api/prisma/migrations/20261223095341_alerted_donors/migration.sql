-- AlterTable
ALTER TABLE "BloodRequest" ADD COLUMN     "alertsSentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RequestMatch" ADD COLUMN     "alertedAt" TIMESTAMP(3);
