-- CreateEnum
CREATE TYPE "OnlinePaymentStatus" AS ENUM ('PENDING', 'PAID', 'CLOSED');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'ONLINE';

-- AlterTable
ALTER TABLE "room_types" ADD COLUMN     "weekend_price_paise" INTEGER;

-- CreateTable
CREATE TABLE "online_payments" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "link_id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "status" "OnlinePaymentStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "online_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "bill_id" UUID,
    "stay_id" UUID,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "hidden_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "online_payments_link_id_key" ON "online_payments"("link_id");

-- CreateIndex
CREATE INDEX "online_payments_restaurant_id_idx" ON "online_payments"("restaurant_id");

-- CreateIndex
CREATE INDEX "online_payments_bill_id_idx" ON "online_payments"("bill_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_bill_id_key" ON "reviews"("bill_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_stay_id_key" ON "reviews"("stay_id");

-- CreateIndex
CREATE INDEX "reviews_restaurant_id_created_at_idx" ON "reviews"("restaurant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_bill_id_restaurant_id_key" ON "reviews"("bill_id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_stay_id_restaurant_id_key" ON "reviews"("stay_id", "restaurant_id");

-- AddForeignKey
ALTER TABLE "online_payments" ADD CONSTRAINT "online_payments_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_payments" ADD CONSTRAINT "online_payments_bill_id_restaurant_id_fkey" FOREIGN KEY ("bill_id", "restaurant_id") REFERENCES "bills"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_bill_id_restaurant_id_fkey" FOREIGN KEY ("bill_id", "restaurant_id") REFERENCES "bills"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_stay_id_restaurant_id_fkey" FOREIGN KEY ("stay_id", "restaurant_id") REFERENCES "stays"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- One open payment page for each bill, so guests can't pay the same bill twice.
CREATE UNIQUE INDEX "online_payments_one_open" ON "online_payments"("bill_id") WHERE "status" = 'PENDING';
ALTER TABLE "online_payments" ADD CONSTRAINT "online_payments_amount" CHECK ("amount_paise" > 0);

-- A review is about exactly one visit.
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_one_visit" CHECK (num_nonnulls("bill_id", "stay_id") = 1);
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "room_types" ADD CONSTRAINT "room_types_weekend_price" CHECK ("weekend_price_paise" > 0);
