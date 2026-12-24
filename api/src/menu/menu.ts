import type { Response } from 'express';
import type { RestaurantData } from '../db/restaurant-data.js';
import { HttpError } from '../http/errors.js';
import { parseId } from '../http/input.js';

export const noPhoto = () =>
  new HttpError(404, 'NOT_FOUND', 'This photo no longer exists.');

/** A restaurant's whole menu, in the order it is shown. */
export async function readMenu({ category }: RestaurantData) {
  const categories = await category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      menuItems: {
        orderBy: { name: 'asc' },
        select: {
          id: true,
          categoryId: true,
          name: true,
          description: true,
          pricePaise: true,
          diet: true,
          isAvailable: true,
          photo: { select: { id: true } },
        },
      },
    },
  });
  return categories.map(({ menuItems, ...rest }) => ({
    ...rest,
    dishes: menuItems.map(({ photo, ...dish }) => ({
      ...dish,
      photoId: photo?.id ?? null,
    })),
  }));
}

export async function sendPhoto(data: RestaurantData, photoId: unknown, res: Response) {
  const id = parseId(photoId, noPhoto());
  const photo = await data.dishPhoto.findUnique({ where: { id } });
  if (!photo) throw noPhoto();
  // A new photo gets a new address, so this one never changes.
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.type('image/webp').send(Buffer.from(photo.webp));
}
