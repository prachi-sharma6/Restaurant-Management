import { Router } from 'express';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { HttpError } from '../http/errors.js';
import { parseId } from '../http/input.js';
import type { Live } from '../live/live.js';
import { cancelReservation } from './reservations.js';

/** What admins do with the reservations of their own restaurant. */
export function createReservationRoutes(allow: RoleGuard, live: Live) {
  const router = Router();
  const admin = allow('RESTAURANT_ADMIN');

  router.get('/', admin, async (_req, res) => {
    const reservations = await restaurantData(res).reservation.findMany({
      where: { cancelledAt: null, endsAt: { gt: new Date() } },
      orderBy: [{ startsAt: 'asc' }, { tableLabel: 'asc' }],
      select: {
        id: true,
        tableLabel: true,
        guestName: true,
        phone: true,
        people: true,
        startsAt: true,
      },
    });
    res.json({ reservations });
  });

  router.post('/:id/cancel', admin, async (req, res) => {
    const noReservation = new HttpError(
      404,
      'NOT_FOUND',
      'This reservation no longer exists.',
    );
    const data = restaurantData(res);
    await cancelReservation(data, parseId(req.params.id, noReservation));
    live.publish(data.restaurantId, { about: 'reservations' });
    res.status(204).end();
  });

  return router;
}
