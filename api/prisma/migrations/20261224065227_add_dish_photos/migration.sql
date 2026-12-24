-- CreateTable
CREATE TABLE "dish_photos" (
    "id" UUID NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "webp" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dish_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dish_photos_restaurant_id_idx" ON "dish_photos"("restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "dish_photos_menu_item_id_restaurant_id_key" ON "dish_photos"("menu_item_id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "menu_items_id_restaurant_id_key" ON "menu_items"("id", "restaurant_id");

-- AddForeignKey
ALTER TABLE "dish_photos" ADD CONSTRAINT "dish_photos_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dish_photos" ADD CONSTRAINT "dish_photos_menu_item_id_restaurant_id_fkey" FOREIGN KEY ("menu_item_id", "restaurant_id") REFERENCES "menu_items"("id", "restaurant_id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Photos are always resized before they are saved.
ALTER TABLE "dish_photos"
    ADD CONSTRAINT "dish_photos_size" CHECK (octet_length("webp") BETWEEN 1 AND 1048576);
