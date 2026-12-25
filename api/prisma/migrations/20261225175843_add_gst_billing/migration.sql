-- AlterTable
ALTER TABLE "bills" ADD COLUMN     "business_date" DATE,
ADD COLUMN     "cgst_paise" INTEGER,
ADD COLUMN     "closed_by" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "discount_by" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "discount_paise" INTEGER,
ADD COLUMN     "discount_percent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "discount_reason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "financial_year" INTEGER,
ADD COLUMN     "gst_percent" INTEGER,
ADD COLUMN     "number" INTEGER,
ADD COLUMN     "round_off_paise" INTEGER,
ADD COLUMN     "seller_address" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "seller_gstin" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "seller_name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sgst_paise" INTEGER,
ADD COLUMN     "subtotal_paise" INTEGER;

-- CreateTable
CREATE TABLE "billing_settings" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "business_name" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "gstin" TEXT NOT NULL DEFAULT '',
    "gst_percent" INTEGER NOT NULL DEFAULT 0,
    "waiter_discount_percent" INTEGER NOT NULL DEFAULT 10,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_counters" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "financial_year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bill_counters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_settings_restaurant_id_key" ON "billing_settings"("restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "bill_counters_restaurant_id_financial_year_key" ON "bill_counters"("restaurant_id", "financial_year");

-- CreateIndex
CREATE INDEX "bills_restaurant_id_business_date_idx" ON "bills"("restaurant_id", "business_date");

-- CreateIndex
CREATE UNIQUE INDEX "bills_restaurant_id_financial_year_number_key" ON "bills"("restaurant_id", "financial_year", "number");

-- AddForeignKey
ALTER TABLE "billing_settings" ADD CONSTRAINT "billing_settings_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_counters" ADD CONSTRAINT "bill_counters_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Bills closed before GST billing had no discount or tax, and keep having no number.
UPDATE "bills" SET
    "subtotal_paise" = "total_paise",
    "discount_paise" = 0,
    "gst_percent" = 0,
    "cgst_paise" = 0,
    "sgst_paise" = 0,
    "round_off_paise" = 0,
    "business_date" = ("closed_at" AT TIME ZONE 'Asia/Kolkata')::date,
    "seller_name" = "restaurants"."name"
FROM "restaurants"
WHERE "restaurants"."id" = "bills"."restaurant_id" AND "closed_at" IS NOT NULL;

-- Rules that Prisma cannot describe.
ALTER TABLE "bills"
    ADD CONSTRAINT "bills_discount_range" CHECK ("discount_percent" BETWEEN 0 AND 100),
    ADD CONSTRAINT "bills_number_only_when_closed" CHECK (
        ("number" IS NULL) = ("financial_year" IS NULL)
        AND ("number" IS NULL OR ("number" > 0 AND "closed_at" IS NOT NULL))),
    ADD CONSTRAINT "bills_add_up" CHECK (
        ("closed_at" IS NULL AND num_nonnulls("subtotal_paise", "discount_paise", "gst_percent",
            "cgst_paise", "sgst_paise", "round_off_paise", "business_date") = 0)
        OR ("closed_at" IS NOT NULL AND num_nulls("subtotal_paise", "discount_paise", "gst_percent",
            "cgst_paise", "sgst_paise", "round_off_paise", "business_date") = 0
            AND "discount_paise" BETWEEN 0 AND "subtotal_paise"
            AND "gst_percent" IN (0, 5, 18)
            AND "cgst_paise" >= 0 AND "cgst_paise" = "sgst_paise"
            AND "total_paise" = "subtotal_paise" - "discount_paise" + "cgst_paise"
                + "sgst_paise" + "round_off_paise"));
ALTER TABLE "billing_settings"
    ADD CONSTRAINT "billing_settings_gst_rate" CHECK (
        "gst_percent" IN (0, 5, 18) AND ("gst_percent" = 0 OR "gstin" <> '')),
    ADD CONSTRAINT "billing_settings_waiter_discount" CHECK ("waiter_discount_percent" BETWEEN 0 AND 100);
