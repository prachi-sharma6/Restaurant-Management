import { type RequestHandler, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { SessionCookie } from '../auth/cookie.js';
import { allowAnyone } from '../auth/guards.js';
import { signIn } from '../auth/routes.js';
import type { Database } from '../db/client.js';
import {
  SAMPLE_PHONE,
  sampleEmails,
  sampleRestaurants,
  sampleStays,
  superAdmin,
} from '../db/sample-data.js';
import { Role } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { parseBody } from '../http/input.js';
import { toDate, today } from '../rooms/dates.js';
import { nextResetAt } from './reset.js';

const showcase = sampleRestaurants[0]!;
const roleSchema = z.strictObject({ role: z.enum(Role) });

const emailFor = (role: Role) =>
  role === 'SUPER_ADMIN'
    ? superAdmin.email
    : showcase.staff.find((person) => person.role === role)!.email;

/** Tells the pages whether this is the public demo, and lets visitors in with one click. */
export function createDemoRoutes(db: Database, cookie: SessionCookie, isDemo: boolean) {
  const router = Router();

  if (!isDemo) {
    router.get('/', allowAnyone, (_req, res) => void res.json({ demo: null }));
    return router;
  }

  router.get('/', allowAnyone, async (_req, res) => {
    const table = await db.diningTable.findFirst({
      where: { restaurant: { slug: showcase.slug } },
      orderBy: { label: 'asc' },
      select: { qrToken: true },
    });
    // A room where a sample guest is staying today, so visitors can try room service.
    const now = toDate(today());
    const stay = await db.stay.findFirst({
      where: {
        restaurant: { slug: showcase.slug },
        guestName: sampleStays[0]!.guestName,
        phone: SAMPLE_PHONE,
        cancelledAt: null,
        checkIn: { lte: now },
        checkOut: { gte: now },
      },
      select: { room: { select: { qrToken: true } } },
    });
    res.json({
      demo: {
        nextResetAt: nextResetAt(),
        guestPath: table && `/t/${table.qrToken}`,
        roomPath: stay?.room ? `/room/${stay.room.qrToken}` : null,
        roomDigits: SAMPLE_PHONE.slice(-4),
        bookingPath: `/book/${showcase.slug}`,
        restaurantPath: `/r/${showcase.slug}`,
      },
    });
  });

  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Please wait a few minutes.');
    },
  });
  router.post('/sign-in', allowAnyone, limit, async (req, res) => {
    const { role } = parseBody(roleSchema, req.body, 'Choose a role.');
    const { id } = await db.user.findUniqueOrThrow({ where: { email: emailFor(role) } });
    res.json({ user: await signIn(db, cookie, req, res, id) });
  });

  return router;
}

/** Strangers share the demo, so a few things that would spoil it for others are off. */
export function createDemoLimits(db: Database) {
  const router = Router();

  const noPhotos: RequestHandler = () => {
    throw new HttpError(403, 'DEMO', 'Adding photos is turned off in the demo.');
  };
  const keepSampleStaff: RequestHandler<{ id: string }> = async (req, _res, next) => {
    const id = z.uuid().safeParse(req.params.id);
    const person = id.success && (await db.user.findUnique({ where: { id: id.data } }));
    if (person && sampleEmails.includes(person.email)) {
      throw new HttpError(
        403,
        'DEMO',
        'The demo accounts can’t be changed. Add a new person to try this.',
      );
    }
    next();
  };
  router.use('/menu/dishes/:id/photo', (req, res, next) =>
    req.method === 'PUT' ? noPhotos(req, res, next) : next(),
  );
  router.use('/staff/:id', keepSampleStaff);
  return router;
}
