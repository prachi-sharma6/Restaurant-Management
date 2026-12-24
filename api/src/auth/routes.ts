import { type Request, type Response, Router } from 'express';
import { z } from 'zod';
import type { Database } from '../db/client.js';
import { HttpError } from '../http/errors.js';
import type { SessionCookie } from './cookie.js';
import { allowAnyone } from './guards.js';
import { createLoginLimits } from './login-limits.js';
import { hashPassword, verifyPassword } from './password.js';
import { endSession, findSessionUser, startSession } from './sessions.js';

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(200),
});

// Checked when no account matches, so a wrong email takes as long as a wrong password.
const unusedHash = hashPassword('no account has this password');

/** Starts a session for someone who may sign in, and ends the one this browser had before. */
export async function signIn(
  db: Database,
  cookie: SessionCookie,
  req: Request,
  res: Response,
  userId: string,
  checkedAt = new Date(),
) {
  const previousToken = cookie.read(req);
  if (previousToken) await endSession(db, previousToken);

  const token = await startSession(db, userId, checkedAt);
  cookie.write(res, token);
  return findSessionUser(db, token);
}

export function createAuthRoutes(db: Database, cookie: SessionCookie) {
  const router = Router();

  router.get('/session', allowAnyone, async (req, res) => {
    const token = cookie.read(req);
    res.json({ user: token ? await findSessionUser(db, token) : null });
  });

  router.post('/login', allowAnyone, ...createLoginLimits(), async (req, res) => {
    const input = credentialsSchema.safeParse(req.body);
    if (!input.success) {
      throw new HttpError(400, 'BAD_REQUEST', 'Enter your email and password.');
    }

    const { email, password } = input.data;
    const checkedAt = new Date();
    const account = await db.user.findUnique({
      where: { email },
      select: { id: true, passwordHash: true, isActive: true },
    });
    const matches = await verifyPassword(
      password,
      account?.passwordHash ?? (await unusedHash),
    );
    // One message for every reason, so nobody can find out which emails have accounts.
    if (!account?.passwordHash || !account.isActive || !matches) {
      throw new HttpError(
        401,
        'WRONG_CREDENTIALS',
        'The email or password is not correct.',
      );
    }

    res.json({ user: await signIn(db, cookie, req, res, account.id, checkedAt) });
  });

  router.post('/logout', allowAnyone, async (req, res) => {
    const token = cookie.read(req);
    if (token) await endSession(db, token);
    cookie.clear(res);
    res.status(204).end();
  });

  return router;
}
