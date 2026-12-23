-- AlterTable
ALTER TABLE "User" ADD COLUMN     "demoGroup" TEXT;

-- CreateIndex
CREATE INDEX "User_demoGroup_createdAt_idx" ON "User"("demoGroup", "createdAt");
