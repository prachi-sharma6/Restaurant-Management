import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const SEVEN = '2027-03-10T13:30:00.000Z';
const EIGHT = '2027-03-10T14:30:00.000Z';
let answers: Record<string, () => Response>;
let sent: Record<string, unknown>[];

const times = (date: string, people: number, free: string[]) => () =>
  Response.json({
    restaurant: 'Saffron Court',
    firstDate: '2027-03-10',
    lastDate: '2027-04-09',
    maxPeople: 6,
    date,
    people,
    times: [SEVEN, EIGHT].map((startsAt) => ({
      startsAt,
      isFree: free.includes(startsAt),
    })),
  });

beforeEach(() => {
  sent = [];
  answers = {
    'GET /booking/restaurants/saffron-court': times('2027-03-10', 2, [SEVEN]),
    'GET /booking/reservations/secret': () =>
      Response.json({
        reservation: {
          guestName: 'Meera Iyer',
          people: 2,
          startsAt: SEVEN,
          cancelledAt: null,
          restaurant: { name: 'Saffron Court', slug: 'saffron-court' },
        },
      }),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      if (body) sent.push(JSON.parse(body as string));
      const answer = answers[`${method} ${path.replace('/api', '')}`];
      return answer?.() ?? Response.json({ error: { message: 'Lost' } }, { status: 500 });
    }),
  );
  render(
    <MemoryRouter initialEntries={['/book/saffron-court']}>
      <App />
    </MemoryRouter>,
  );
});

const fillIn = async () => {
  // Shown in Indian time, although the answer is in UTC.
  fireEvent.click(await screen.findByLabelText('7:00 pm'));
  fireEvent.change(screen.getByLabelText('Your name'), {
    target: { value: 'Meera Iyer' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '98765 43210' },
  });
};
const book = async () =>
  fireEvent.click(
    await screen.findByRole('button', { name: /^Book .*10 March.*7:00 pm/ }),
  );

describe('Booking a table', () => {
  it('offers only free times and shows the reservation afterwards', async () => {
    await fillIn();
    expect(screen.queryByLabelText('8:00 pm')).toBeNull();
    answers['POST /booking/restaurants/saffron-court/reservations'] = () =>
      Response.json({ token: 'secret' }, { status: 201 });
    await book();
    expect(await screen.findByText('Your table is booked')).toBeTruthy();
    expect(sent).toMatchObject([{ startsAt: SEVEN, people: 2, phone: '98765 43210' }]);
  });

  it('keeps the same key when a lost answer is tried again', async () => {
    await fillIn();
    await book();
    expect((await screen.findByRole('alert')).textContent).toBe('Lost');
    await book();
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.clientKey).toBe(sent[0]!.clientKey);
  });

  it('never books a time that belongs to another date', async () => {
    await fillIn();
    let arrive = () => {};
    const waiting = new Promise<void>((resolve) => (arrive = resolve));
    const next = times('2027-03-11', 2, []);
    const normal = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (path, options) => {
      if (!String(path).includes('2027-03-11')) return normal(path, options);
      await waiting;
      return next();
    });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-03-11' } });
    const button = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: 'Choose a time' });
    expect(button().disabled).toBe(true);
    arrive();
    expect(await screen.findByText(/No tables are free on this date/)).toBeTruthy();
    expect(button().disabled).toBe(true);
  });
});
