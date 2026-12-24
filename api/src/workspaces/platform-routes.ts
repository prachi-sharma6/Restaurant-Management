import { Router } from 'express';
import type { RoleGuard } from '../auth/guards.js';
import type { Database } from '../db/client.js';

/** For super admins, who look after every restaurant and so use the whole database. */
export function createPlatformRoutes(db: Database, allow: RoleGuard) {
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

  return router;
}
