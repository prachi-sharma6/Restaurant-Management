import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { findSessionUser, startSession } from '../auth/sessions.js';
import { createDatabase } from '../db/client.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, testDatabaseUrl } from '../db/test-database.js';
import { type Attempt, type Client, clientFor, sessionCookie } from '../db/test-staff.js';
import type { Role } from '../generated/prisma/client.js';

const db = createDatabase(testDatabaseUrl());
let app: ReturnType<typeof createApp>;
const signIn = async (slug: string, role: Role = 'RESTAURANT_ADMIN') =>
  clientFor(app, '/api/staff', await sessionCookie(db, slug, role));
const person = (slug: string, role: Role) =>
  db.user.findFirstOrThrow({ where: { restaurant: { slug }, role } });
const everyone = () => db.user.findMany({ orderBy: { id: 'asc' } });
const login = (email: string, password: string) =>
  clientFor(app, '/api/auth')('post', '/login').send({ email, password });

const PASSWORD = 'a-long-test-phrase';
const newPerson = {
  name: 'Tara Joshi',
  email: ' Tara@Saffron.example.com ',
  role: 'WAITER',
  password: PASSWORD,
};

let a: Client;

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  app = createApp({ db, secureCookies: false });
  a = await signIn('saffron-court');
});

afterAll(() => db.$disconnect());

describe('Staff', () => {
  it('lists only the own restaurant, without anything secret', async () => {
    const { body } = await a('get', '');
    expect(body.staff).toHaveLength(3);
    for (const entry of body.staff) {
      expect(Object.keys(entry).sort()).toEqual([
        'email',
        'id',
        'isActive',
        'name',
        'role',
      ]);
      expect(entry.email).toContain('saffron');
    }
  });

  it('can be added and then sign in', async () => {
    expect((await a('post', '').send(newPerson)).status).toBe(201);
    const { status, body } = await login('tara@saffron.example.com', PASSWORD);
    expect(status).toBe(200);
    expect(body.user).toMatchObject({
      name: 'Tara Joshi',
      role: 'WAITER',
      restaurant: { name: 'Saffron Court' },
    });
  });

  it('are refused with wrong details or an email in use', async () => {
    const before = await everyone();
    for (const part of [
      { name: ' ' },
      { email: 'not-an-email' },
      { password: 'too-short' },
      { role: 'RESTAURANT_ADMIN' },
      { role: 'SUPER_ADMIN' },
      { restaurantId: 'anything' },
      { isActive: true },
    ]) {
      const { status } = await a('post', '').send({ ...newPerson, ...part });
      expect(status, JSON.stringify(part)).toBe(400);
    }
    const { email } = await person('coastal-leaf', 'WAITER');
    const taken = await a('post', '').send({ ...newPerson, email });
    expect(taken.status).toBe(409);
    expect(await everyone()).toEqual(before);
  });

  it('get a new role on their next request', async () => {
    const waiter = await person('saffron-court', 'WAITER');
    const token = await startSession(db, waiter.id);
    const change = await a('patch', `/${waiter.id}`).send({ role: 'KITCHEN' });
    expect(change.status).toBe(204);
    expect((await findSessionUser(db, token))?.role).toBe('KITCHEN');
  });
});

describe('Signing staff out', () => {
  it('happens when the account is turned off, and lasts after it is turned on', async () => {
    const { id } = await person('saffron-court', 'WAITER');
    const token = await startSession(db, id);
    expect(await findSessionUser(db, token)).not.toBeNull();

    expect((await a('patch', `/${id}`).send({ isActive: false })).status).toBe(204);
    expect(await findSessionUser(db, token)).toBeNull();
    expect((await a('patch', `/${id}`).send({ isActive: true })).status).toBe(204);
    expect(await findSessionUser(db, token)).toBeNull();
    const next = await startSession(db, id, new Date(Date.now() + 5));
    expect(await findSessionUser(db, next)).not.toBeNull();
  });

  it('happens when the password is changed, and only the new one works', async () => {
    await a('post', '').send(newPerson);
    const email = 'tara@saffron.example.com';
    const { id } = await db.user.findUniqueOrThrow({ where: { email } });
    const token = await startSession(db, id);
    // Someone who was signing in with the old password at that moment.
    const checkedAt = new Date();

    const changed = await a('put', `/${id}/password`).send({
      password: 'another-phrase',
    });
    expect(changed.status).toBe(204);
    expect(await findSessionUser(db, token)).toBeNull();
    const late = await startSession(db, id, checkedAt);
    expect(await findSessionUser(db, late)).toBeNull();

    expect((await login(email, PASSWORD)).status).toBe(401);
    const { headers } = await login(email, 'another-phrase');
    const cookie = headers['set-cookie']![0]!.split(';')[0]!;
    const session = await clientFor(app, '/api/auth', cookie)('get', '/session');
    expect(session.body.user.name).toBe('Tara Joshi');
  });
});

describe('Who can manage staff', () => {
  const changesTo = (id: string): Attempt[] => [
    ['patch', `/${id}`, { name: 'Changed' }],
    ['patch', `/${id}`, { role: 'KITCHEN' }],
    ['patch', `/${id}`, { isActive: false }],
    ['put', `/${id}/password`, { password: 'taken-over-now' }],
  ];

  it('does not let admins change admin accounts, including their own', async () => {
    const own = await person('saffron-court', 'RESTAURANT_ADMIN');
    const before = await everyone();
    for (const [method, path, body] of changesTo(own.id)) {
      const answer = await a(method, path).send(body);
      expect(answer.status).toBe(403);
      expect(answer.body.error.code).toBe('ADMIN_ACCOUNT');
    }
    const waiter = await person('saffron-court', 'WAITER');
    const promote = await a('patch', `/${waiter.id}`).send({ role: 'RESTAURANT_ADMIN' });
    expect(promote.status).toBe(400);
    expect(await everyone()).toEqual(before);
  });

  it("answers 'not found' for real ids outside the restaurant", async () => {
    const outside = [
      await person('coastal-leaf', 'WAITER'),
      await person('coastal-leaf', 'RESTAURANT_ADMIN'),
      await db.user.findFirstOrThrow({ where: { role: 'SUPER_ADMIN' } }),
    ];
    const before = await everyone();
    const unknown = await a('patch', `/${crypto.randomUUID()}`).send({ name: 'X' });
    for (const { id } of outside) {
      for (const [method, path, body] of changesTo(id)) {
        const answer = await a(method, path).send(body);
        expect(answer.status).toBe(404);
        expect(answer.body).toEqual(unknown.body);
      }
    }
    expect(await everyone()).toEqual(before);
  });

  it('does not let other roles or visitors in', async () => {
    const { id } = await person('saffron-court', 'WAITER');
    const waiter = await signIn('saffron-court', 'WAITER');
    const kitchen = await signIn('saffron-court', 'KITCHEN');
    const visitor = clientFor(app, '/api/staff');
    const before = await everyone();
    const attempts: Attempt[] = [['get', ''], ['post', '', newPerson], ...changesTo(id)];
    for (const [method, path, body] of attempts) {
      expect((await waiter(method, path).send(body)).status).toBe(403);
      expect((await kitchen(method, path).send(body)).status).toBe(403);
      expect((await visitor(method, path).send(body)).status).toBe(401);
    }
    expect(await everyone()).toEqual(before);
  });
});
