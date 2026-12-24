import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDatabase } from '../db/client.js';
import { DEMO_PASSWORD } from '../db/sample-data.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, testDatabaseUrl } from '../db/test-database.js';
import { hashPassword, verifyPassword } from './password.js';

const db = createDatabase(testDatabaseUrl());
let app: ReturnType<typeof createApp>;

const WAITER = 'waiter@saffron.example.com';
const accounts = {
  platform: 'super@example.com',
  admin: 'admin@saffron.example.com',
  waiter: WAITER,
  kitchen: 'kitchen@saffron.example.com',
};
type Workspace = keyof typeof accounts;
const workspaces = Object.keys(accounts) as Workspace[];

const login = (email: unknown, password: unknown = DEMO_PASSWORD) =>
  request(app).post('/api/auth/login').send({ email, password });

const cookieFrom = (res: request.Response) => res.get('Set-Cookie')?.[0] ?? '';

const signIn = async (email: string) => {
  const res = await login(email);
  expect(res.status).toBe(200);
  return cookieFrom(res).split(';')[0]!;
};

const open = (workspace: Workspace, cookie = '') =>
  request(app).get(`/api/workspaces/${workspace}`).set('Cookie', cookie);

// Hashing is slow on purpose, so the accounts are prepared once and reset between tests.
let demoHash: string | null;

beforeAll(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: true });
  demoHash = (await db.user.findFirstOrThrow()).passwordHash;
});

beforeEach(async () => {
  await db.session.deleteMany();
  await db.user.updateMany({ data: { isActive: true, passwordHash: demoHash } });
  // A new app starts with fresh attempt limits.
  app = createApp({ db, secureCookies: false });
});

afterAll(() => db.$disconnect());

describe('Passwords', () => {
  it('are stored as salted hashes', async () => {
    const [first, second] = await Promise.all([hashPassword('a'), hashPassword('a')]);
    expect(first).not.toBe(second);
    expect(await verifyPassword('a', first)).toBe(true);
    expect(await verifyPassword('b', first)).toBe(false);
  });
});

describe('Signing in', () => {
  it('returns the person without any password data', async () => {
    const res = await login(`  ${WAITER.toUpperCase()} `);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Rohan Das',
      role: 'WAITER',
      restaurant: { id: expect.any(String), name: 'Saffron Court' },
    });
  });

  it('gives the same answer for every kind of failure', async () => {
    await db.user.update({
      where: { email: accounts.kitchen },
      data: { isActive: false },
    });
    await db.user.update({
      where: { email: accounts.admin },
      data: { passwordHash: null },
    });

    const failures = await Promise.all([
      login(WAITER, 'wrong'),
      login('nobody@example.com'),
      login(accounts.kitchen),
      login(accounts.admin),
    ]);
    for (const res of failures) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual(failures[0]!.body);
      expect(cookieFrom(res)).toBe('');
    }
  });

  it('rejects input that is not text', async () => {
    for (const bad of [undefined, null, '', { contains: '@' }, ['a']]) {
      expect((await login(bad)).status).toBe(400);
      app = createApp({ db, secureCookies: false });
    }
    expect((await request(app).post('/api/auth/login')).status).toBe(400);
  });

  it('blocks more guesses after five failures, even with the right password', async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await login(WAITER, 'wrong')).status).toBe(401);
    }
    const blocked = await login(WAITER);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
    // Writing the email differently must not reset the count.
    expect((await login(` ${WAITER.toUpperCase()}`)).status).toBe(429);
    expect((await login(accounts.kitchen)).status).toBe(200);
  });

  it('does not count successful sign-ins as failures', async () => {
    for (let attempt = 0; attempt < 7; attempt++) await signIn(WAITER);
  });
});

describe('Sessions', () => {
  it('use a cookie that scripts and other sites cannot use', async () => {
    const cookie = cookieFrom(await login(WAITER));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    app = createApp({ db, secureCookies: true });
    expect(cookieFrom(await login(WAITER))).toMatch(/^__Host-.*Secure/);
  });

  it('never store the usable token', async () => {
    const token = (await signIn(WAITER)).split('=')[1]!;
    const [session] = await db.session.findMany();
    expect(session!.tokenHash).not.toContain(token);
  });

  it('stop working after signing out, even if the cookie was copied', async () => {
    const cookie = await signIn(WAITER);
    expect((await open('waiter', cookie)).status).toBe(200);

    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    expect((await open('waiter', cookie)).status).toBe(401);
  });

  it('stop working when they expire', async () => {
    const cookie = await signIn(WAITER);
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    expect((await open('waiter', cookie)).status).toBe(401);
    const res = await request(app).get('/api/auth/session').set('Cookie', cookie);
    expect(res.body).toEqual({ user: null });
  });

  it('stop working as soon as the account is turned off', async () => {
    const cookie = await signIn(WAITER);
    await db.user.update({ where: { email: WAITER }, data: { isActive: false } });
    expect((await open('waiter', cookie)).status).toBe(401);
  });

  it('get a new token at every sign-in and drop the old one', async () => {
    const first = await signIn(WAITER);
    const res = await login(WAITER).set('Cookie', first);
    expect(cookieFrom(res).split(';')[0]).not.toBe(first);
    expect((await open('waiter', first)).status).toBe(401);
  });

  it('cannot be made up', async () => {
    expect((await open('waiter', 'dineflow_session=made-up')).status).toBe(401);
  });
});

describe('Roles', () => {
  it.each(workspaces)('let %s open only its own workspace', async (own) => {
    const cookie = await signIn(accounts[own]);
    for (const workspace of workspaces) {
      const res = await open(workspace, cookie);
      expect(res.status, workspace).toBe(workspace === own ? 200 : 403);
    }
  });

  it('are required everywhere', async () => {
    for (const workspace of workspaces) {
      expect((await open(workspace)).status, workspace).toBe(401);
    }
  });

  it("show staff only their own restaurant's data", async () => {
    const names = async (email: string) => {
      const res = await open('admin', await signIn(email));
      return res.body.staff.map((person: { name: string }) => person.name);
    };
    expect(await names(accounts.admin)).toEqual([
      'Asha Verma',
      'Imran Qureshi',
      'Rohan Das',
    ]);
    expect(await names('admin@coastal.example.com')).toEqual([
      'Joseph Mathew',
      'Lakshmi Iyer',
      'Meera Nair',
    ]);
  });
});
