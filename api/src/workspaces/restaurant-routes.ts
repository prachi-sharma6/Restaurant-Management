import { Router } from 'express';
import { restaurantData, type RoleGuard } from '../auth/guards.js';

/**
 * What restaurant staff see first after signing in. These routes are not given the database,
 * only their own restaurant's data.
 */
export function createRestaurantRoutes(allow: RoleGuard) {
  const router = Router();

  router.get('/admin', allow('RESTAURANT_ADMIN'), async (_req, res) => {
    const data = restaurantData(res);
    const [dishes, tables, staff] = await Promise.all([
      data.menuItem.count(),
      data.diningTable.count(),
      data.user.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, role: true, isActive: true },
      }),
    ]);
    res.json({ dishes, tables, staff });
  });

  router.get('/waiter', allow('WAITER'), async (_req, res) => {
    const tables = await restaurantData(res).diningTable.findMany({
      orderBy: { label: 'asc' },
      select: { id: true, label: true, seats: true },
    });
    res.json({ tables });
  });

  router.get('/kitchen', allow('KITCHEN'), async (_req, res) => {
    const categories = await restaurantData(res).category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        menuItems: {
          orderBy: { name: 'asc' },
          select: { id: true, name: true, diet: true, isAvailable: true },
        },
      },
    });
    res.json({
      categories: categories.map(({ menuItems, ...category }) => ({
        ...category,
        dishes: menuItems,
      })),
    });
  });

  return router;
}
