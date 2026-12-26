-- Existing rooms and stays get a code of their own.
ALTER TABLE "rooms" ADD COLUMN "qr_token" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "rooms" ALTER COLUMN "qr_token" DROP DEFAULT;
CREATE UNIQUE INDEX "rooms_qr_token_key" ON "rooms"("qr_token");

ALTER TABLE "stays" ADD COLUMN "order_token" UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN "called_at" TIMESTAMPTZ(3);
ALTER TABLE "stays" ALTER COLUMN "order_token" DROP DEFAULT;
CREATE UNIQUE INDEX "stays_order_token_key" ON "stays"("order_token");

ALTER TABLE "bills" ADD COLUMN "stay_id" UUID,
    ADD COLUMN "open_stay_id" UUID;
CREATE UNIQUE INDEX "bills_open_stay_id_key" ON "bills"("open_stay_id");
CREATE INDEX "bills_stay_id_idx" ON "bills"("stay_id");
ALTER TABLE "bills" ADD CONSTRAINT "bills_stay_id_restaurant_id_fkey" FOREIGN KEY ("stay_id", "restaurant_id") REFERENCES "stays"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A bill belongs to a table or a stay, never both. An open one names exactly one of them.
ALTER TABLE "bills" DROP CONSTRAINT "bills_open_or_closed";
ALTER TABLE "bills"
    ADD CONSTRAINT "bills_table_or_stay" CHECK ("table_id" IS NULL OR "stay_id" IS NULL),
    ADD CONSTRAINT "bills_open_or_closed" CHECK (
        ("closed_at" IS NULL AND "open_table_id" IS NOT DISTINCT FROM "table_id"
            AND "open_stay_id" IS NOT DISTINCT FROM "stay_id"
            AND ("table_id" IS NOT NULL OR "stay_id" IS NOT NULL)
            AND "total_paise" IS NULL AND "payment_method" IS NULL)
        OR ("closed_at" IS NOT NULL AND "open_table_id" IS NULL AND "open_stay_id" IS NULL
            AND "total_paise" IS NOT NULL AND "total_paise" >= 0
            AND ("payment_method" IS NOT NULL OR "total_paise" = 0))
    );
