import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { explain, HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';
import { sortTables } from './sort.js';

const tableSchema = z.strictObject({
  label: text(20).min(1),
  seats: z.int().min(1).max(50),
});
const HELP = 'Enter a table name of up to 20 characters and between 1 and 50 seats.';

const noTable = () => new HttpError(404, 'NOT_FOUND', 'This table no longer exists.');
const errors = {
  P2002: () =>
    new HttpError(409, 'NAME_TAKEN', 'You already have a table with this name.'),
  P2025: noTable,
};

/** Table management for restaurant admins, limited to their own restaurant's data. */
export function createTableRoutes(allow: RoleGuard) {
  const router = Router();
  const admin = allow('RESTAURANT_ADMIN');

  router.get('/', admin, async (_req, res) => {
    const tables = await restaurantData(res).diningTable.findMany({
      select: { id: true, label: true, seats: true, qrToken: true },
    });
    res.json({ tables: sortTables(tables) });
  });

  /** The secret codes to print, for tables and hotel rooms. */
  router.get('/codes', admin, async (_req, res) => {
    const { diningTable, room } = restaurantData(res);
    const select = { id: true, label: true, qrToken: true };
    const [tables, rooms] = await Promise.all([
      diningTable.findMany({ select }),
      room.findMany({ select }),
    ]);
    res.json({ tables: sortTables(tables), rooms: sortTables(rooms) });
  });

  router.post('/', admin, async (req, res) => {
    const table = parseBody(tableSchema, req.body, HELP);
    const { diningTable, restaurantId } = restaurantData(res);
    const { id } = await explain(
      diningTable.create({ data: { ...table, restaurantId } }),
      errors,
    );
    res.status(201).json({ id });
  });

  router.patch('/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noTable());
    const data = parseBody(tableSchema.partial(), req.body, HELP);
    await explain(
      restaurantData(res).diningTable.update({ where: { id }, data }),
      errors,
    );
    res.status(204).end();
  });

  router.delete('/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noTable());
    const { bill, diningTable, reservation, reservationSlot } = restaurantData(res);
    // Paid bills keep the table's name. An open one makes the database refuse the deletion.
    await bill.updateMany({
      where: { tableId: id, closedAt: { not: null } },
      data: { tableId: null },
    });
    // The same goes for reservations: past and cancelled ones keep the name, others refuse.
    const now = new Date();
    await reservationSlot.deleteMany({
      where: { tableId: id, reservation: { endsAt: { lte: now } } },
    });
    await reservation.updateMany({
      where: {
        tableId: id,
        OR: [{ cancelledAt: { not: null } }, { endsAt: { lte: now } }],
      },
      data: { tableId: null },
    });
    await explain(diningTable.delete({ where: { id } }), {
      P2003: () =>
        new HttpError(
          409,
          'TABLE_IN_USE',
          'Close this table’s bill and cancel its reservations before deleting it.',
        ),
      P2025: noTable,
    });
    res.status(204).end();
  });

  /** Ends the old QR code, for example after someone shared a photo of it. */
  router.post('/:id/new-code', admin, async (req, res) => {
    const id = parseId(req.params.id, noTable());
    const data = { qrToken: crypto.randomUUID() };
    await explain(
      restaurantData(res).diningTable.update({ where: { id }, data }),
      errors,
    );
    res.status(204).end();
  });

  return router;
}
