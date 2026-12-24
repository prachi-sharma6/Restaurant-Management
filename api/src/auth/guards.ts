import type { RequestHandler, Response } from 'express';
import type { Database } from '../db/client.js';
import type { Role } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import type { SessionCookie } from './cookie.js';
import { findSessionUser, type SessionUser } from './sessions.js';

/** Allows a request only for a signed-in person with one of these roles. */
export function createRoleGuard(db: Database, cookie: SessionCookie) {
  return (...roles: Role[]): RequestHandler =>
    async (req, res, next) => {
      const token = cookie.read(req);
      const user = token ? await findSessionUser(db, token) : null;
      if (!user) throw new HttpError(401, 'NOT_SIGNED_IN', 'Sign in to continue.');
      if (!roles.includes(user.role)) {
        throw new HttpError(403, 'WRONG_ROLE', 'Your account cannot open this.');
      }
      res.locals.user = user;
      next();
    };
}

export type RoleGuard = ReturnType<typeof createRoleGuard>;

/** The restaurant of the signed-in person. Never taken from anything the browser sends. */
export function currentRestaurantId(res: Response): string {
  const user = res.locals.user as SessionUser | undefined;
  if (!user?.restaurant) throw new Error('This route needs a restaurant staff role.');
  return user.restaurant.id;
}
