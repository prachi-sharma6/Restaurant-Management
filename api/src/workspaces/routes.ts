import { Router } from 'express';
import { currentRestaurantId, type RoleGuard } from '../auth/guards.js';
import type { Database } from '../db/client.js';

/** What each role sees first after signing in. */
export function createWorkspaceRoutes(db: Database, allow: RoleGuard) {
  const router = Router();

  router.get('/platform', allow('SUPER_ADMIN'), async (_req, res) => {
    const restaurants = await db.restaurant.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        _count: { select: { users: true, tables: true, menuItems: true } },
      },
    });
    res.json({
      restaurants: restaurants.map(({ id, name, _count }) => ({
        id,
        name,
        staff: _count.users,
        tables: _count.tables,
        dishes: _count.menuItems,
      })),
    });
  });

  router.get('/admin', allow('RESTAURANT_ADMIN'), async (_req, res) => {
    const where = { restaurantId: currentRestaurantId(res) };
    const [dishes, tables, staff] = await Promise.all([
      db.menuItem.count({ where }),
      db.diningTable.count({ where }),
      db.user.findMany({
        where,
        orderBy: { name: 'asc' },
        select: { id: true, name: true, role: true, isActive: true },
      }),
    ]);
    res.json({ dishes, tables, staff });
  });

  router.get('/waiter', allow('WAITER'), async (_req, res) => {
    const tables = await db.diningTable.findMany({
      where: { restaurantId: currentRestaurantId(res) },
      orderBy: { label: 'asc' },
      select: { id: true, label: true, seats: true },
    });
    res.json({ tables });
  });

  router.get('/kitchen', allow('KITCHEN'), async (_req, res) => {
    const categories = await db.category.findMany({
      where: { restaurantId: currentRestaurantId(res) },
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
