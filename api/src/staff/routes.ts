import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import { hashPassword } from '../auth/password.js';
import type { RestaurantData } from '../db/restaurant-data.js';
import type { Prisma } from '../generated/prisma/client.js';
import { explain, HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';

/**
 * The only roles an admin can give or change. Admin accounts are left out, so admins cannot
 * lock themselves or each other out, and nobody can give themselves more rights.
 */
const MANAGED_ROLES = ['WAITER', 'KITCHEN'] as const;

const password = z.string().min(10).max(200);
const changesSchema = z.strictObject({
  name: text(80).min(1),
  role: z.enum(MANAGED_ROLES),
  isActive: z.boolean(),
});
const newPersonSchema = z.strictObject({
  name: changesSchema.shape.name,
  role: changesSchema.shape.role,
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password,
});
const passwordSchema = z.strictObject({ password });

const PERSON_HELP =
  'Enter a name, a valid email, a role and a password of at least 10 characters.';
const CHANGES_HELP = 'Enter a name and choose waiter or kitchen.';
const PASSWORD_HELP = 'Use a password of at least 10 characters.';

const noPerson = () =>
  new HttpError(404, 'NOT_FOUND', 'This staff account no longer exists.');
const emailTaken = () =>
  new HttpError(409, 'EMAIL_TAKEN', 'This email can’t be used. Enter a different one.');

/** Changes a waiter or kitchen account. The role is checked in the same step as the change. */
async function changePerson(
  { user }: RestaurantData,
  id: string,
  data: Prisma.UserUncheckedUpdateInput,
) {
  const { count } = await user.updateMany({
    where: { id, role: { in: [...MANAGED_ROLES] } },
    data,
  });
  if (count > 0) return;
  if (await user.findUnique({ where: { id }, select: { id: true } })) {
    throw new HttpError(403, 'ADMIN_ACCOUNT', 'Admin accounts can’t be changed here.');
  }
  throw noPerson();
}

/** Staff management for restaurant admins, limited to their own restaurant's data. */
export function createStaffRoutes(allow: RoleGuard) {
  const router = Router();
  const admin = allow('RESTAURANT_ADMIN');

  router.get('/', admin, async (_req, res) => {
    const staff = await restaurantData(res).user.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    res.json({ staff });
  });

  router.post('/', admin, async (req, res) => {
    const { password, ...person } = parseBody(newPersonSchema, req.body, PERSON_HELP);
    const { user, restaurantId } = restaurantData(res);
    const passwordHash = await hashPassword(password);
    const { id } = await explain(
      user.create({ data: { ...person, passwordHash, restaurantId } }),
      { P2002: emailTaken },
    );
    res.status(201).json({ id });
  });

  router.patch('/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noPerson());
    const changes = parseBody(changesSchema.partial(), req.body, CHANGES_HELP);
    // Without this, turning the account on again would bring old sessions back.
    const signOut = changes.isActive === false && { signedOutAt: new Date() };
    await changePerson(restaurantData(res), id, { ...changes, ...signOut });
    res.status(204).end();
  });

  router.put('/:id/password', admin, async (req, res) => {
    const id = parseId(req.params.id, noPerson());
    const { password } = parseBody(passwordSchema, req.body, PASSWORD_HELP);
    const passwordHash = await hashPassword(password);
    await changePerson(restaurantData(res), id, {
      passwordHash,
      signedOutAt: new Date(),
    });
    res.status(204).end();
  });

  return router;
}
