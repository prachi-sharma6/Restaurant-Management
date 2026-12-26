import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { suggestDishes } from '../menu/library';
import { searchByName } from '../menu/search';
import type { FreeRoom } from '../rooms/rooms';

const room = (more: Partial<FreeRoom>): FreeRoom => ({
  id: 'r1',
  name: 'Courtyard Double',
  description: 'Quiet.',
  beds: '1 queen bed',
  sleeps: 2,
  pricePaise: 320000,
  weekendPricePaise: null,
  totalPaise: 640000,
  amenities: ['WIFI'],
  roomsLeft: 3,
  place: { name: 'Saffron Court', slug: 'saffron-court', city: 'Jaipur' },
  ...more,
});
const kochi = { name: 'Coastal Leaf', slug: 'coastal-leaf', city: 'Kochi' };

let rooms: FreeRoom[];
let sent: { path: string; body?: Record<string, unknown> }[];
let answers: Record<string, () => Response>;

beforeEach(() => {
  sent = [];
  rooms = [
    room({}),
    room({ id: 'r2', name: 'Terrace Suite', pricePaise: 680000, roomsLeft: 0 }),
    room({
      id: 'r3',
      name: 'Backwater Double',
      pricePaise: 450000,
      totalPaise: 900000,
      amenities: ['WIFI', 'VIEW'],
      roomsLeft: 1,
      place: kochi,
    }),
  ];
  answers = {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (address: string, { method, body }: RequestInit) => {
      const url = new URL(address, 'http://test');
      const path = url.pathname.replace('/api', '');
      if (method !== 'GET')
        sent.push({ path, body: JSON.parse((body as string) ?? '{}') });
      const answer = answers[`${method} ${path}`];
      if (answer) return answer();
      if (path === '/stays/search') {
        const asked = Object.fromEntries(url.searchParams);
        return Response.json({
          checkIn: '2027-03-10',
          checkOut: '2027-03-12',
          ...asked,
          guests: Number(asked.guests ?? 2),
          firstDate: '2027-03-10',
          lastDate: '2028-03-09',
          maxGuests: 10,
          rooms,
        });
      }
      if (path === '/demo') return Response.json({ demo: null });
      return Response.json({ error: { message: 'Lost' } }, { status: 500 });
    }),
  );
});

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const names = () =>
  within(screen.getByRole('region', { name: 'Rooms' }))
    .getAllByRole('heading', { level: 2 })
    .map(({ textContent }) => textContent);

describe('Finding a room', () => {
  it('shows free rooms first, by price, and says when few are left', async () => {
    open('/stays');
    await screen.findByText('Only 1 left');
    expect(names()).toEqual(['Courtyard Double', 'Backwater Double', 'Terrace Suite']);
    expect(screen.getByText('Full on these dates')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Choose Terrace/ })).toBeNull();
    expect(screen.getByText('2 kinds of room are free')).toBeTruthy();
  });

  it('filters by what a room must have and by place, and can be cleared', async () => {
    open('/stays');
    fireEvent.click(await screen.findByLabelText('View'));
    expect(names()).toEqual(['Backwater Double']);
    fireEvent.change(screen.getByLabelText('Place'), {
      target: { value: 'saffron-court' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear the filters' }));
    expect(names()).toHaveLength(3);
  });

  it('keeps the length of the stay when the arrival moves', async () => {
    open('/stays');
    fireEvent.change(await screen.findByLabelText('Check-in'), {
      target: { value: '2027-04-30' },
    });
    await screen.findByText(/from Fri, 30 Apr to Sun, 2 May/);
  });

  it('books with the price that was shown, and keeps the key on a retry', async () => {
    open('/stays');
    fireEvent.click(await screen.findByRole('button', { name: /Choose Courtyard/ }));
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Meera' } });
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '98765 43210' },
    });
    const press = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Book this room' }));
    press();
    expect((await screen.findByRole('alert')).textContent).toBe('Lost');

    answers['POST /stays/rooms/r1'] = () =>
      Response.json({ token: 't' }, { status: 201 });
    answers['GET /stays/booking/t'] = () =>
      Response.json({
        stay: {
          place: rooms[0]!.place,
          roomLabel: '101',
          roomTypeName: 'Courtyard Double',
          guestName: 'Meera',
          guests: 2,
          checkIn: '2027-03-10',
          checkOut: '2027-03-12',
          totalPaise: 640000,
          cancelledAt: null,
          canCancel: false,
        },
      });
    press();
    await screen.findByText('Your room is booked');
    expect(screen.getByText('Courtyard Double, room 101')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull();
    expect(sent[0]!.body).toMatchObject({ checkIn: '2027-03-10', totalPaise: 640000 });
    expect(sent[1]!.body).toEqual(sent[0]!.body);
  });
});

describe('Searching dishes', () => {
  const menu = ['Paneer Butter Masala', 'Butter Naan', 'Masala Dosa', 'Dal Makhani'].map(
    (name) => ({ name }),
  );
  const find = (typed: string) => searchByName(typed, menu).map(({ name }) => name);

  it('needs only a few letters', () => {
    expect(find('but')).toEqual(['Butter Naan', 'Paneer Butter Masala']);
    expect(find('mas')).toEqual(['Masala Dosa', 'Paneer Butter Masala']);
    expect(find('but ma')).toEqual(['Paneer Butter Masala']);
    expect(find('bn')).toEqual(['Butter Naan']);
    expect(find('khan')).toEqual(['Dal Makhani']);
    expect(find('pizza')).toEqual([]);
    expect(find('  ')).toEqual([]);
  });

  it('suggests known dishes that are not on the menu yet', () => {
    const suggested = suggestDishes('paneer', ['paneer biryani', 'paneer tikka']).map(
      ({ name }) => name,
    );
    expect(suggested[0]).toBe('Paneer Butter Masala');
    expect(suggested).not.toContain('Paneer Tikka');
    expect(suggestDishes('Samosa', [])).toEqual([]);
    expect(suggestDishes('chicken', [])).toEqual([]);
  });
});

describe('Taking an order at the table', () => {
  const dish = (id: string, name: string, isAvailable = true) => ({
    id,
    categoryId: 'c',
    name,
    description: '',
    pricePaise: 10000,
    diet: 'VEG',
    isAvailable,
    photoId: null,
  });

  it('adds the first match with Enter and sends the order', async () => {
    answers['GET /auth/session'] = () =>
      Response.json({
        user: {
          id: 'u',
          name: 'Rohan',
          role: 'WAITER',
          restaurant: { id: 'x', name: 'Saffron Court', slug: 'saffron-court' },
        },
      });
    answers['GET /workspaces/waiter'] = () =>
      Response.json({
        tables: [{ id: 't1', label: 'T1', seats: 2, bill: null, reservations: [] }],
        rooms: [],
      });
    answers['GET /order-menu'] = () =>
      Response.json({
        categories: [
          {
            id: 'c',
            name: 'All',
            dishes: [dish('d0', 'Naan', false), dish('d1', 'Butter Naan')],
          },
        ],
      });
    answers['POST /tables/t1/orders'] = () => Response.json({ id: 'o' }, { status: 201 });
    open('/waiter');
    fireEvent.click(await screen.findByRole('button', { name: 'Take an order for T1' }));
    const search = await screen.findByLabelText('Search the menu');
    for (let time = 0; time < 2; time++) {
      fireEvent.change(search, { target: { value: 'na' } });
      // The sold-out dish fits better, but it cannot be ordered.
      fireEvent.keyDown(search, { key: 'Enter' });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Send to the kitchen' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      path: '/tables/t1/orders',
      body: { totalPaise: 20000, items: [{ dishId: 'd1', quantity: 2 }] },
    });
  });
});
