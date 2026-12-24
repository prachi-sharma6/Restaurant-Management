-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "table_id" UUID,
    "table_label" TEXT NOT NULL,
    "token" UUID NOT NULL,
    "client_key" UUID NOT NULL,
    "guest_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "people" INTEGER NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation_slots" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "table_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reservation_slots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservations_token_key" ON "reservations"("token");

-- CreateIndex
CREATE INDEX "reservations_restaurant_id_starts_at_idx" ON "reservations"("restaurant_id", "starts_at");

-- CreateIndex
CREATE INDEX "reservations_table_id_idx" ON "reservations"("table_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_id_restaurant_id_key" ON "reservations"("id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_restaurant_id_client_key_key" ON "reservations"("restaurant_id", "client_key");

-- CreateIndex
CREATE INDEX "reservation_slots_reservation_id_idx" ON "reservation_slots"("reservation_id");

-- CreateIndex
CREATE INDEX "reservation_slots_restaurant_id_starts_at_idx" ON "reservation_slots"("restaurant_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "reservation_slots_table_id_starts_at_key" ON "reservation_slots"("table_id", "starts_at");

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_table_id_restaurant_id_fkey" FOREIGN KEY ("table_id", "restaurant_id") REFERENCES "dining_tables"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_slots" ADD CONSTRAINT "reservation_slots_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_slots" ADD CONSTRAINT "reservation_slots_reservation_id_restaurant_id_fkey" FOREIGN KEY ("reservation_id", "restaurant_id") REFERENCES "reservations"("id", "restaurant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_slots" ADD CONSTRAINT "reservation_slots_table_id_restaurant_id_fkey" FOREIGN KEY ("table_id", "restaurant_id") REFERENCES "dining_tables"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "reservations"
    ADD CONSTRAINT "reservations_people_range" CHECK ("people" BETWEEN 1 AND 50),
    ADD CONSTRAINT "reservations_name_not_blank" CHECK (btrim("guest_name") <> ''),
    ADD CONSTRAINT "reservations_ends_after_start" CHECK ("ends_at" > "starts_at");

-- Slots must sit on whole half hours. Otherwise 19:00 and 19:10 would count as different slots,
-- and the unique rule could not stop them from overlapping.
ALTER TABLE "reservation_slots"
    ADD CONSTRAINT "reservation_slots_half_hours" CHECK (mod(extract(epoch FROM "starts_at"), 1800) = 0);
