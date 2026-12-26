import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { seedSampleData } from '../db/seed.js';
import { clearDatabase, createTestDatabase } from '../db/test-database.js';
import { clientFor } from '../db/test-staff.js';
import { type AskModel, createAssistant, type MenuDish } from './assistant.js';
import { budgetIn, matchByWords } from './keywords.js';

const dish = (name: string, rupees: number, more: Partial<MenuDish> = {}): MenuDish => ({
  id: name,
  name,
  description: '',
  category: 'Mains',
  pricePaise: rupees * 100,
  diet: 'VEG',
  ...more,
});
const menu = [
  dish('Kadhai Paneer', 299, { description: 'Paneer with peppers.' }),
  dish('Paneer Tikka', 349, { category: 'Starters' }),
  dish('Chilli Chicken', 199, { diet: 'NON_VEG' }),
  dish('Sweet Lassi', 89, { category: 'Drinks' }),
  dish('Plain Rice', 120),
];
const names = (question: string) => matchByWords(question, menu).map(({ name }) => name);

describe('Matching plain words', () => {
  it('keeps to the taste, diet and budget', () => {
    expect(names('something spicy and veg under ₹300')).toEqual(['Kadhai Paneer']);
    expect(names('spicy under 200')).toEqual(['Chilli Chicken']);
    expect(names('paneer')).toEqual(['Kadhai Paneer', 'Paneer Tikka']);
    expect(names('a cold drink')).toEqual(['Sweet Lassi']);
    expect(names('pizza')).toEqual([]);
  });

  it('understands the ways people write a budget', () => {
    for (const text of [
      'under 300',
      'below ₹300',
      'upto rs. 300',
      '300 rupees',
      '₹300',
    ]) {
      expect(budgetIn(text), text).toBe(30_000);
    }
    expect(budgetIn('dinner for 4')).toBeNull();
  });
});

describe('The assistant', () => {
  const answering = (dishes: number[]): AskModel =>
    vi.fn(async () => ({ reply: 'Try these.', dishes }));

  it('returns only real dishes, whatever the model says', async () => {
    const { advise } = createAssistant({ ask: answering([1, 99, -1, 1, 0]), perDay: 5 });
    expect(await advise('anything', menu)).toEqual({
      reply: 'Try these.',
      dishIds: ['Paneer Tikka', 'Kadhai Paneer'],
      source: 'ai',
    });
  });

  it('matches words when the model fails or the day’s questions are used up', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = createAssistant({
      ask: () => Promise.reject(new Error('down')),
      perDay: 5,
    });
    expect(await broken.advise('paneer', menu)).toMatchObject({ source: 'words' });
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();

    const ask = answering([0]);
    const limited = createAssistant({ ask, perDay: 1 });
    expect((await limited.advise('paneer', menu)).source).toBe('ai');
    expect((await limited.advise('paneer', menu)).source).toBe('words');
    expect(ask).toHaveBeenCalledOnce();
  });

  it('always sends allergy questions to a person', async () => {
    const { advise } = createAssistant({ ask: answering([0]), perDay: 5 });
    expect((await advise('I have a nut allergy', menu)).reply).toContain('ask a waiter');
  });
});

describe('Asking at a table', () => {
  const db = createTestDatabase();
  beforeAll(async () => {
    await clearDatabase(db);
    await seedSampleData(db, { withDemoPasswords: false });
  });
  afterAll(() => db.$disconnect());

  it('sends the model this restaurant’s available dishes and nothing else', async () => {
    const ask = vi.fn<AskModel>(async () => ({ reply: 'Here.', dishes: [0] }));
    const assistant = createAssistant({ ask, perDay: 50 });
    const app = createApp({ db, secureCookies: false, assistant });
    const visitor = clientFor(app, '/api');
    const { qrToken, restaurantId } = await db.diningTable.findFirstOrThrow({
      where: { label: 'T1', restaurant: { slug: 'saffron-court' } },
    });
    const soldOut = await db.menuItem.findFirstOrThrow({ where: { restaurantId } });
    await db.menuItem.update({
      where: { id: soldOut.id },
      data: { isAvailable: false },
    });
    const suggest = (question: unknown) =>
      visitor('post', `/guest/${qrToken}/suggest`).send({ question });

    const res = await suggest('something nice');
    expect(res.status).toBe(200);
    const [question, dishes] = ask.mock.calls[0]!;
    expect(question).toBe('something nice');
    expect(dishes).toHaveLength(46);
    expect(dishes.map(({ id }) => id)).not.toContain(soldOut.id);
    const own = await db.menuItem.findMany({ where: { restaurantId } });
    expect(own.map(({ id }) => id)).toContain(res.body.dishIds[0]);

    for (const bad of ['', 'x'.repeat(201), 5]) {
      expect((await suggest(bad)).status).toBe(400);
    }
    for (let i = 0; i < 11; i++) await suggest('more');
    expect((await suggest('more')).status).toBe(429);
  });
});
