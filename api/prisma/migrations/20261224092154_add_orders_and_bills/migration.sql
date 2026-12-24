-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'UPI');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('NEW', 'PREPARING', 'READY', 'SERVED', 'CANCELLED');

-- AlterTable
-- The default gives every existing table its own code. New ones get theirs from the API.
ALTER TABLE "dining_tables" ADD COLUMN     "qr_token" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "dining_tables" ALTER COLUMN "qr_token" DROP DEFAULT;

-- CreateTable
CREATE TABLE "bills" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "table_id" UUID,
    "open_table_id" UUID,
    "table_label" TEXT NOT NULL,
    "closed_at" TIMESTAMPTZ(3),
    "total_paise" INTEGER,
    "payment_method" "PaymentMethod",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "client_key" UUID NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'NEW',
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "diet" "diet" NOT NULL,
    "price_paise" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bills_open_table_id_key" ON "bills"("open_table_id");

-- CreateIndex
CREATE INDEX "bills_restaurant_id_closed_at_idx" ON "bills"("restaurant_id", "closed_at");

-- CreateIndex
CREATE INDEX "bills_table_id_idx" ON "bills"("table_id");

-- CreateIndex
CREATE UNIQUE INDEX "bills_id_restaurant_id_key" ON "bills"("id", "restaurant_id");

-- CreateIndex
CREATE INDEX "orders_restaurant_id_status_idx" ON "orders"("restaurant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "orders_id_restaurant_id_key" ON "orders"("id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_bill_id_number_key" ON "orders"("bill_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "orders_restaurant_id_client_key_key" ON "orders"("restaurant_id", "client_key");

-- CreateIndex
CREATE INDEX "order_items_restaurant_id_idx" ON "order_items"("restaurant_id");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "dining_tables_qr_token_key" ON "dining_tables"("qr_token");

-- CreateIndex
CREATE UNIQUE INDEX "dining_tables_id_restaurant_id_key" ON "dining_tables"("id", "restaurant_id");

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_table_id_restaurant_id_fkey" FOREIGN KEY ("table_id", "restaurant_id") REFERENCES "dining_tables"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_bill_id_restaurant_id_fkey" FOREIGN KEY ("bill_id", "restaurant_id") REFERENCES "bills"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_restaurant_id_fkey" FOREIGN KEY ("order_id", "restaurant_id") REFERENCES "orders"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that hold even if the app has a bug.
ALTER TABLE "bills"
    ADD CONSTRAINT "bills_open_or_closed" CHECK (
        ("closed_at" IS NULL AND "open_table_id" IS NOT NULL AND "open_table_id" = "table_id"
            AND "total_paise" IS NULL AND "payment_method" IS NULL)
        OR ("closed_at" IS NOT NULL AND "open_table_id" IS NULL AND "total_paise" IS NOT NULL
            AND "total_paise" >= 0 AND ("payment_method" IS NOT NULL OR "total_paise" = 0))
    );
ALTER TABLE "orders"
    ADD CONSTRAINT "orders_number_positive" CHECK ("number" > 0);
ALTER TABLE "order_items"
    ADD CONSTRAINT "order_items_price_not_negative" CHECK ("price_paise" >= 0),
    ADD CONSTRAINT "order_items_quantity_range" CHECK ("quantity" BETWEEN 1 AND 20);
