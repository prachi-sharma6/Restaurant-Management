import type { RequestHandler, Response } from 'express';
import type { Database } from '../db/client.js';
import { forRestaurant, type RestaurantData } from '../db/restaurant-data.js';
import type { Role } from '../generated/prisma/client.js';
import { markAsAccessRule } from '../http/access-rules.js';
import { HttpError } from '../http/errors.js';
import type { SessionCookie } from './cookie.js';
import { findSessionUser, type SessionUser } from './sessions.js';

/** For the few routes that must work before signing in. */
export const allowAnyone = markAsAccessRule((_req, _res, next) => next());

/** Allows a request only for a signed-in person with one of these roles. */
export function createRoleGuard(db: Database, cookie: SessionCookie) {
  return (...roles: [Role, ...Role[]]): RequestHandler =>
    markAsAccessRule(async (req, res, next) => {
      const token = cookie.read(req);
      const user = token ? await findSessionUser(db, token) : null;
      if (!user) throw new HttpError(401, 'NOT_SIGNED_IN', 'Sign in to continue.');
      if (!roles.includes(user.role)) {
        throw new HttpError(403, 'WRONG_ROLE', 'Your account cannot open this.');
      }
      res.locals.user = user;
      if (user.restaurant) {
        res.locals.restaurantData = forRestaurant(db, user.restaurant.id);
      }
      next();
    });
}

export type RoleGuard = ReturnType<typeof createRoleGuard>;

/** Who is asking, for routes behind a role rule. */
export function signedInUser(res: Response): SessionUser {
  const user = res.locals.user as SessionUser | undefined;
  if (!user) throw new Error('This route needs a role rule.');
  return user;
}

/**
 * Data of the signed-in person's own restaurant. The restaurant comes from their account,
 * never from anything the browser sends.
 */
export function restaurantData(res: Response): RestaurantData {
  const data = res.locals.restaurantData as RestaurantData | undefined;
  if (!data) throw new Error('This route needs a restaurant staff role.');
  return data;
}
