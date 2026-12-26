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

const POPULAR_DAYS = 30;
const POPULAR_DISHES = 5;
/** Fewer than this says more about one table than about the dish. */
const POPULAR_FROM = 5;

/** Ids of the dishes guests ordered most in the last month, best first. */
export async function readPopular({ orderItem, menuItem }: RestaurantData) {
  const since = new Date(Date.now() - POPULAR_DAYS * 86_400_000);
  // Bills keep the names of dishes, so an old bill never changes with the menu.
  const sold = await orderItem.groupBy({
    by: ['name'],
    where: { order: { status: 'SERVED', bill: { closedAt: { gte: since } } } },
    _sum: { quantity: true },
  });
  const dishes = await menuItem.findMany({
    where: {
      name: { in: sold.map(({ name }) => name) },
      isAvailable: true,
    },
    select: { id: true, name: true },
  });
  const count = new Map(sold.map(({ name, _sum }) => [name, _sum.quantity ?? 0]));
  return dishes
    .map(({ id, name }) => ({ id, name, sold: count.get(name)! }))
    .filter(({ sold }) => sold >= POPULAR_FROM)
    .sort((a, b) => b.sold - a.sold || a.name.localeCompare(b.name))
    .slice(0, POPULAR_DISHES)
    .map(({ id }) => id);
}

export async function sendPhoto(data: RestaurantData, photoId: unknown, res: Response) {
  const id = parseId(photoId, noPhoto());
  const photo = await data.dishPhoto.findUnique({ where: { id } });
  if (!photo) throw noPhoto();
  // A new photo gets a new address, so this one never changes.
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.type('image/webp').send(Buffer.from(photo.webp));
}
