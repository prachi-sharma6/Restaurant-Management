import { createHash, randomBytes } from 'node:crypto';
import type { Database } from '../db/client.js';

/** One long restaurant shift. Staff then sign in again. */
export const SESSION_HOURS = 12;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function startSession(db: Database, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);

  await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  return token;
}

export async function endSession(db: Database, token: string) {
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/**
 * Finds who is signed in. The person is read from the database every time, so turning off
 * an account or changing its role takes effect on the next request.
 */
export async function findSessionUser(db: Database, token: string) {
  const session = await db.session.findFirst({
    where: {
      tokenHash: hashToken(token),
      expiresAt: { gt: new Date() },
      user: { isActive: true },
    },
    select: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          restaurant: { select: { id: true, name: true } },
        },
      },
    },
  });
  return session?.user ?? null;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof findSessionUser>>>;
