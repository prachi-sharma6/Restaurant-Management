import express, { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { Diet, Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import { toDishPhoto } from './photo.js';

const categorySchema = z.strictObject({ name: text(60).min(1) });

const dishSchema = z.strictObject({
  name: text(80).min(1),
  description: text(300).default(''),
  pricePaise: z.int().min(0).max(100_000_00),
  diet: z.enum(Diet),
  categoryId: z.uuid(),
});
const dishChangesSchema = z
  .strictObject({
    ...dishSchema.shape,
    description: text(300),
    isAvailable: z.boolean(),
  })
  .partial();

const CATEGORY_HELP = 'Enter a category name of up to 60 characters.';
const DISH_HELP = 'Check the dish: it needs a name, a price, a food type and a category.';

const noCategory = () =>
  new HttpError(404, 'NOT_FOUND', 'This category no longer exists.');
const noDish = () => new HttpError(404, 'NOT_FOUND', 'This dish no longer exists.');
const noPhoto = () => new HttpError(404, 'NOT_FOUND', 'This photo no longer exists.');

/** Database errors by Prisma code, turned into something the person can act on. */
async function explain<T>(work: Promise<T>, errors: Record<string, () => HttpError>) {
  try {
    return await work;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && errors[error.code]) {
      throw errors[error.code]!();
    }
    throw error;
  }
}

const categoryErrors = {
  P2002: () => new HttpError(409, 'NAME_TAKEN', 'You already have this category.'),
  P2025: noCategory,
};
const dishErrors = {
  P2002: () => new HttpError(409, 'NAME_TAKEN', 'A dish with this name already exists.'),
  P2003: () => new HttpError(400, 'BAD_REQUEST', 'Choose a category from your menu.'),
  P2025: noDish,
};

/**
 * Menu management for restaurant admins. These routes are not given the database, only their
 * own restaurant's data, so an id from another restaurant is simply not found.
 */
export function createMenuRoutes(allow: RoleGuard) {
  const router = Router();
  const admin = allow('RESTAURANT_ADMIN');

  router.get('/', admin, async (_req, res) => {
    const categories = await restaurantData(res).category.findMany({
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
    res.json({
      categories: categories.map(({ menuItems, ...category }) => ({
        ...category,
        dishes: menuItems.map(({ photo, ...dish }) => ({
          ...dish,
          photoId: photo?.id ?? null,
        })),
      })),
    });
  });

  router.post('/categories', admin, async (req, res) => {
    const { name } = parseBody(categorySchema, req.body, CATEGORY_HELP);
    const { category, restaurantId } = restaurantData(res);
    const last = await category.aggregate({ _max: { sortOrder: true } });
    const sortOrder = (last._max.sortOrder ?? 0) + 1;
    const { id } = await explain(
      category.create({ data: { restaurantId, name, sortOrder } }),
      categoryErrors,
    );
    res.status(201).json({ id });
  });

  router.patch('/categories/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noCategory());
    const data = parseBody(categorySchema, req.body, CATEGORY_HELP);
    await explain(
      restaurantData(res).category.update({ where: { id }, data }),
      categoryErrors,
    );
    res.status(204).end();
  });

  router.delete('/categories/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noCategory());
    const { category, menuItem } = restaurantData(res);
    const notEmpty = () =>
      new HttpError(
        409,
        'CATEGORY_NOT_EMPTY',
        'Move or delete the dishes in this category first.',
      );
    if ((await menuItem.count({ where: { categoryId: id } })) > 0) throw notEmpty();
    // The database refuses too, in case a dish was added a moment ago.
    await explain(category.delete({ where: { id } }), {
      P2003: notEmpty,
      P2025: noCategory,
    });
    res.status(204).end();
  });

  router.post('/dishes', admin, async (req, res) => {
    const dish = parseBody(dishSchema, req.body, DISH_HELP);
    const { menuItem, restaurantId } = restaurantData(res);
    const { id } = await explain(
      menuItem.create({ data: { ...dish, restaurantId } }),
      dishErrors,
    );
    res.status(201).json({ id });
  });

  router.patch('/dishes/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noDish());
    const data = parseBody(dishChangesSchema, req.body, DISH_HELP);
    await explain(
      restaurantData(res).menuItem.update({ where: { id }, data }),
      dishErrors,
    );
    res.status(204).end();
  });

  router.delete('/dishes/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noDish());
    await explain(restaurantData(res).menuItem.delete({ where: { id } }), dishErrors);
    res.status(204).end();
  });

  const readPhoto = express.raw({ type: 'image/*', limit: '8mb' });

  router.put('/dishes/:id/photo', admin, readPhoto, async (req, res) => {
    const menuItemId = parseId(req.params.id, noDish());
    const { menuItem, dishPhoto, restaurantId } = restaurantData(res);
    if (!(await menuItem.findUnique({ where: { id: menuItemId } }))) throw noDish();

    const file: unknown = req.body;
    const webp = await toDishPhoto(Buffer.isBuffer(file) ? file : Buffer.alloc(0));
    const id = crypto.randomUUID();
    await explain(
      dishPhoto.upsert({
        where: { menuItemId_restaurantId: { menuItemId, restaurantId } },
        create: { id, restaurantId, menuItemId, webp },
        update: { id, webp },
      }),
      { P2003: noDish },
    );
    res.json({ photoId: id });
  });

  router.delete('/dishes/:id/photo', admin, async (req, res) => {
    const menuItemId = parseId(req.params.id, noDish());
    const { count } = await restaurantData(res).dishPhoto.deleteMany({
      where: { menuItemId },
    });
    if (count === 0) throw noPhoto();
    res.status(204).end();
  });

  router.get('/photos/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noPhoto());
    const photo = await restaurantData(res).dishPhoto.findUnique({ where: { id } });
    if (!photo) throw noPhoto();
    // A new photo gets a new address, so this one never changes.
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.type('image/webp').send(Buffer.from(photo.webp));
  });

  return router;
}
