-- DropIndex
DROP INDEX IF EXISTS "user_polarCustomerId_key";
DROP INDEX IF EXISTS "user_polarSubscriptionId_key";

-- AlterTable: drop Polar columns, add Razorpay columns
ALTER TABLE "user" DROP COLUMN IF EXISTS "polarCustomerId";
ALTER TABLE "user" DROP COLUMN IF EXISTS "polarSubscriptionId";
ALTER TABLE "user" ADD COLUMN "razorpayCustomerId" TEXT;
ALTER TABLE "user" ADD COLUMN "razorpaySubscriptionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "user_razorpayCustomerId_key" ON "user"("razorpayCustomerId");
CREATE UNIQUE INDEX "user_razorpaySubscriptionId_key" ON "user"("razorpaySubscriptionId");
