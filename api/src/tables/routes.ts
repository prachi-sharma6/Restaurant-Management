import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { explain, HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';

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
      select: { id: true, label: true, seats: true },
    });
    // T10 belongs after T2, which plain text order gets wrong.
    tables.sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
    res.json({ tables });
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
    await explain(restaurantData(res).diningTable.delete({ where: { id } }), errors);
    res.status(204).end();
  });

  return router;
}
