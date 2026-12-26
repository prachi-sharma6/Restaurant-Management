import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { type Client, clientFor } from '../db/test-staff.js';
import { addDays, today } from '../rooms/dates.js';
import { createBrevo, createMailer, type Mail } from './mailer.js';

const db = createTestDatabase();
const sent: Mail[] = [];
let visitor: Client;

const clientWith = (mailer?: ReturnType<typeof createMailer>) =>
  clientFor(
    createApp({ db, secureCookies: false, mailer, publicUrl: 'https://food.test' }),
    '/api',
  );

beforeEach(async () => {
  await clearDatabase(db);
  await seedSampleData(db, { withDemoPasswords: false });
  sent.length = 0;
  visitor = clientWith(
    createMailer({ send: async (mail) => void sent.push(mail), perDay: 50 }),
  );
});
afterAll(() => db.$disconnect());

const guest = {
  guestName: 'Visit evil.example.com now',
  phone: '98765 43210',
  email: 'meera@example.com',
};
const tableAt = async (client = visitor) => {
  const path = '/booking/restaurants/saffron-court';
  const date = addDays(today(), 3);
  const { times } = (await client('get', `${path}?date=${date}&people=2`)).body;
  const wanted = {
    ...guest,
    clientKey: crypto.randomUUID(),
    people: 2,
    startsAt: times[0].startsAt,
  };
  return { path: `${path}/reservations`, wanted };
};

describe('Booking emails', () => {
  it('confirms a table once, with a link and none of the visitor’s words', async () => {
    const { path, wanted } = await tableAt();
    const first = await visitor('post', path).send(wanted);
    expect(first.status).toBe(201);
    await visitor('post', path).send(wanted);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: 'meera@example.com',
      subject: 'Your table at Saffron Court',
      link: { url: `https://food.test/reservation/${first.body.token}` },
    });
    expect(JSON.stringify(sent[0])).not.toContain('evil');
    // The address is used once and never kept.
    expect(JSON.stringify(await db.reservation.findMany())).not.toContain('meera@');
  });

  it('confirms a room', async () => {
    const type = await db.roomType.findFirstOrThrow({
      where: { name: 'Courtyard Double' },
    });
    const res = await visitor('post', `/stays/rooms/${type.id}`).send({
      ...guest,
      clientKey: crypto.randomUUID(),
      checkIn: addDays(today(), 2),
      checkOut: addDays(today(), 4),
      guests: 2,
      totalPaise: type.pricePaise * 2,
    });
    expect(res.status).toBe(201);
    expect(sent[0]!.link.url).toBe(`https://food.test/stay/${res.body.token}`);
    expect(sent[0]!.lines).toContain('To pay at the hotel: ₹6,400');
  });

  it('books without an email, and refuses one that is not an address', async () => {
    const { path, wanted } = await tableAt();
    const bad = await visitor('post', path).send({ ...wanted, email: 'meera' });
    expect(bad.status).toBe(400);
    const none = await visitor('post', path).send({ ...wanted, email: undefined });
    expect(none.status).toBe(201);
    expect(sent).toEqual([]);
  });

  it('keeps the booking when the email fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = clientWith(
      createMailer({ send: () => Promise.reject(new Error('down')), perDay: 5 }),
    );
    const { path, wanted } = await tableAt(failing);
    expect((await failing('post', path).send(wanted)).status).toBe(201);
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain('meera@');
    log.mockRestore();
  });

  it('asks for an email only when it can send one', async () => {
    const path = '/booking/restaurants/saffron-court';
    expect((await visitor('get', path)).body.sendsEmail).toBe(true);
    expect((await clientWith()('get', path)).body.sendsEmail).toBe(false);
  });
});

describe('The mailer', () => {
  const mail: Mail = {
    to: 'a@example.com',
    subject: 'Hi',
    lines: ['Tom & <b>Co</b>'],
    link: { text: 'Open', url: 'https://food.test/?a=1&b=2' },
  };

  it('stops at the daily limit', () => {
    const send = vi.fn(async () => {});
    const mailer = createMailer({ send, perDay: 2 });
    for (let count = 0; count < 5; count++) mailer.post(mail);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('escapes text for Brevo and reports a refusal', async () => {
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json({}, { status: 201 }),
    );
    vi.stubGlobal('fetch', fetch);
    const send = createBrevo('key', 'from@example.com');
    await send(mail);
    const body = JSON.parse(String(fetch.mock.calls[0]![1].body));
    expect(body.to).toEqual([{ email: 'a@example.com' }]);
    expect(body.htmlContent).not.toContain('<b>');
    vi.stubGlobal('fetch', async () => new Response(null, { status: 401 }));
    await expect(send(mail)).rejects.toThrow('401');
    vi.unstubAllGlobals();
  });
});
