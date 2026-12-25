-- CreateEnum
CREATE TYPE "amenity" AS ENUM ('BREAKFAST', 'WIFI', 'AIR_CONDITIONING', 'BALCONY', 'VIEW', 'BATHTUB', 'WORKSPACE', 'PARKING');

-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN     "city" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "room_types" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "beds" TEXT NOT NULL,
    "sleeps" INTEGER NOT NULL,
    "price_paise" INTEGER NOT NULL,
    "amenities" "amenity"[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "room_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stays" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "room_id" UUID,
    "room_label" TEXT NOT NULL,
    "room_type_name" TEXT NOT NULL,
    "token" UUID NOT NULL,
    "client_key" UUID NOT NULL,
    "guest_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "guests" INTEGER NOT NULL,
    "check_in" DATE NOT NULL,
    "check_out" DATE NOT NULL,
    "total_paise" INTEGER NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "stays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stay_nights" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "stay_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "night" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "stay_nights_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "room_types_restaurant_id_name_key" ON "room_types"("restaurant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "room_types_id_restaurant_id_key" ON "room_types"("id", "restaurant_id");

-- CreateIndex
CREATE INDEX "rooms_room_type_id_idx" ON "rooms"("room_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_restaurant_id_label_key" ON "rooms"("restaurant_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "rooms_id_restaurant_id_key" ON "rooms"("id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "stays_token_key" ON "stays"("token");

-- CreateIndex
CREATE INDEX "stays_restaurant_id_check_out_idx" ON "stays"("restaurant_id", "check_out");

-- CreateIndex
CREATE INDEX "stays_room_id_idx" ON "stays"("room_id");

-- CreateIndex
CREATE UNIQUE INDEX "stays_id_restaurant_id_key" ON "stays"("id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "stays_restaurant_id_client_key_key" ON "stays"("restaurant_id", "client_key");

-- CreateIndex
CREATE INDEX "stay_nights_stay_id_idx" ON "stay_nights"("stay_id");

-- CreateIndex
CREATE INDEX "stay_nights_restaurant_id_idx" ON "stay_nights"("restaurant_id");

-- CreateIndex
CREATE INDEX "stay_nights_night_idx" ON "stay_nights"("night");

-- CreateIndex
CREATE UNIQUE INDEX "stay_nights_room_id_night_key" ON "stay_nights"("room_id", "night");

-- AddForeignKey
ALTER TABLE "room_types" ADD CONSTRAINT "room_types_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_room_type_id_restaurant_id_fkey" FOREIGN KEY ("room_type_id", "restaurant_id") REFERENCES "room_types"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stays" ADD CONSTRAINT "stays_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stays" ADD CONSTRAINT "stays_room_id_restaurant_id_fkey" FOREIGN KEY ("room_id", "restaurant_id") REFERENCES "rooms"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stay_nights" ADD CONSTRAINT "stay_nights_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stay_nights" ADD CONSTRAINT "stay_nights_stay_id_restaurant_id_fkey" FOREIGN KEY ("stay_id", "restaurant_id") REFERENCES "stays"("id", "restaurant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stay_nights" ADD CONSTRAINT "stay_nights_room_id_restaurant_id_fkey" FOREIGN KEY ("room_id", "restaurant_id") REFERENCES "rooms"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules that hold even if the app has a bug.
ALTER TABLE "room_types"
    ADD CONSTRAINT "room_types_name_not_blank" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "room_types_sleeps_range" CHECK ("sleeps" BETWEEN 1 AND 10),
    ADD CONSTRAINT "room_types_price_positive" CHECK ("price_paise" > 0);
ALTER TABLE "rooms"
    ADD CONSTRAINT "rooms_label_not_blank" CHECK (btrim("label") <> '');
ALTER TABLE "stays"
    ADD CONSTRAINT "stays_name_not_blank" CHECK (btrim("guest_name") <> ''),
    ADD CONSTRAINT "stays_guests_range" CHECK ("guests" BETWEEN 1 AND 10),
    ADD CONSTRAINT "stays_nights_range" CHECK ("check_out" - "check_in" BETWEEN 1 AND 30),
    ADD CONSTRAINT "stays_total_not_negative" CHECK ("total_paise" >= 0);
