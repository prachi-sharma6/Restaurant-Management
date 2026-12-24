import { Router } from 'express';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { billTotal, orderDetails } from '../orders/orders.js';
import { DAY_MS, startOfDayInIndia } from '../reservations/times.js';
import { sortTables } from '../tables/sort.js';

/**
 * What restaurant staff see first after signing in. These routes are not given the database,
 * only their own restaurant's data.
 */
export function createRestaurantRoutes(allow: RoleGuard) {
  const router = Router();

  router.get('/admin', allow('RESTAURANT_ADMIN'), async (_req, res) => {
    const data = restaurantData(res);
    const [dishes, tables, staff, today] = await Promise.all([
      data.menuItem.count(),
      data.diningTable.count(),
      data.user.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, role: true, isActive: true },
      }),
      data.bill.aggregate({
        where: { closedAt: { gte: startOfDayInIndia() } },
        _sum: { totalPaise: true },
        _count: true,
      }),
    ]);
    res.json({
      dishes,
      tables,
      staff,
      billsToday: today._count,
      salesTodayPaise: today._sum.totalPaise ?? 0,
    });
  });

  router.get('/waiter', allow('WAITER'), async (_req, res) => {
    const endOfDay = new Date(startOfDayInIndia().getTime() + DAY_MS);
    const tables = await restaurantData(res).diningTable.findMany({
      select: {
        id: true,
        label: true,
        seats: true,
        bills: {
          where: { closedAt: null },
          select: {
            id: true,
            orders: { orderBy: { number: 'asc' }, select: orderDetails },
          },
        },
        reservations: {
          where: {
            cancelledAt: null,
            endsAt: { gt: new Date() },
            startsAt: { lt: endOfDay },
          },
          orderBy: { startsAt: 'asc' },
          select: { id: true, guestName: true, people: true, startsAt: true },
        },
      },
    });
    res.json({
      tables: sortTables(tables).map(({ bills: [bill], ...table }) => ({
        ...table,
        bill: bill ? { ...bill, totalPaise: billTotal(bill.orders) } : null,
      })),
    });
  });

  router.get('/kitchen', allow('KITCHEN'), async (_req, res) => {
    const orders = await restaurantData(res).order.findMany({
      where: { status: { in: ['NEW', 'PREPARING', 'READY'] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { ...orderDetails, bill: { select: { tableLabel: true } } },
    });
    res.json({
      orders: orders.map(({ bill, ...order }) => ({ ...order, table: bill.tableLabel })),
    });
  });

  return router;
}
