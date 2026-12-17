CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED');
ALTER TABLE "User"
  ADD COLUMN "fullName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE';
CREATE TABLE "Session" (
  "sid" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "userId" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("sid")
);
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "User_status_idx" ON "User"("status");
CREATE INDEX "Order_userId_createdAt_idx" ON "Order"("userId", "createdAt");
CREATE INDEX "Rental_userId_createdAt_idx" ON "Rental"("userId", "createdAt");
