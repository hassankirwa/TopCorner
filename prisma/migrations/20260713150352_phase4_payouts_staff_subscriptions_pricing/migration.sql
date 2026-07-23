-- CreateEnum
CREATE TYPE "SubscriptionPlan" AS ENUM ('PLUS');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('INCOMPLETE', 'ACTIVE', 'PAST_DUE', 'CANCELLED');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "service_fee" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "payment_intents" ADD COLUMN     "split_platform_percent" INTEGER,
ADD COLUMN     "subaccount_code" TEXT;

-- AlterTable
ALTER TABLE "pitches" ADD COLUMN     "dynamic_pricing_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "last_minute_discount_percent" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "last_minute_window_hours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "peak_occupancy_threshold" INTEGER NOT NULL DEFAULT 70,
ADD COLUMN     "peak_surcharge_percent" INTEGER NOT NULL DEFAULT 20;

-- CreateTable
CREATE TABLE "payout_profiles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "business_name" TEXT NOT NULL,
    "bank_code" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "subaccount_code" TEXT,
    "platform_fee_percent" INTEGER NOT NULL DEFAULT 10,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venue_staff" (
    "id" TEXT NOT NULL,
    "venue_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "added_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "venue_staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL DEFAULT 'PLUS',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'INCOMPLETE',
    "paystack_customer_code" TEXT,
    "paystack_subscription_code" TEXT,
    "current_period_end" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payout_profiles_user_id_key" ON "payout_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "payout_profiles_subaccount_code_key" ON "payout_profiles"("subaccount_code");

-- CreateIndex
CREATE UNIQUE INDEX "venue_staff_venue_id_user_id_key" ON "venue_staff"("venue_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_user_id_key" ON "subscriptions"("user_id");

-- AddForeignKey
ALTER TABLE "payout_profiles" ADD CONSTRAINT "payout_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_staff" ADD CONSTRAINT "venue_staff_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_staff" ADD CONSTRAINT "venue_staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
