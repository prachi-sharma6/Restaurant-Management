import { createHash, randomBytes } from 'node:crypto';
import type { Database } from '../db/client.js';

/** One long restaurant shift. Staff then sign in again. */
export const SESSION_HOURS = 12;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Starts a session. `checkedAt` is when the account was read, so if the password is changed
 * while someone signs in with the old one, their session does not count.
 */
export async function startSession(
  db: Database,
  userId: string,
  checkedAt: Date = new Date(),
) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);

  await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt, createdAt: checkedAt },
  });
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
      createdAt: true,
      user: {
        select: {
          signedOutAt: true,
          id: true,
          name: true,
          role: true,
          restaurant: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });
  if (!session) return null;
  const { signedOutAt, ...user } = session.user;
  return signedOutAt && session.createdAt <= signedOutAt ? null : user;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof findSessionUser>>>;
