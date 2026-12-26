import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { goTo } from '../lib/goTo';
import type { Order, OrderStatus } from '../orders/orders';

vi.mock('../lib/goTo', () => ({ goTo: vi.fn() }));

type Handler = (body: unknown) => Response;
let handlers: Record<string, Handler>;
let sent: { key: string; body: Record<string, unknown> }[];
let streams: FakeEventSource[];

class FakeEventSource {
  static CLOSED = 2;
  readyState = 1;
  onmessage?: () => void;
  close = vi.fn();
  constructor(readonly url: string) {
    streams.push(this);
  }
}

const fail = (status: number, message: string) =>
  Response.json({ error: { message } }, { status });
const done = () => new Response(null, { status: 204 });

const order = (status: OrderStatus, more: Partial<Order> = {}): Order => ({
  id: 'o1',
  number: 1,
  status,
  note: '',
  createdAt: new Date(Date.now() - 12 * 60_000).toISOString(),
  items: [{ id: 'i1', name: 'Butter Naan', diet: 'VEG', pricePaise: 6000, quantity: 2 }],
  ...more,
});
const signedInAs = (role: string) => () =>
  Response.json({
    user: { id: 'u', name: 'Sam', role, restaurant: { id: 'r', name: 'Saffron Court' } },
  });

beforeEach(() => {
  sessionStorage.clear();
  sent = [];
  streams = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      const key = `${method} ${path.replace('/api', '')}`;
      const json = body ? JSON.parse(body as string) : undefined;
      if (method !== 'GET') sent.push({ key, body: json });
      return handlers[key]?.(json) ?? fail(404, `No handler: ${key}`);
    }),
  );
});

const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));

describe('The guest page', () => {
  const dish = (id: string, name: string, pricePaise: number) => ({
    id,
    categoryId: 'c1',
    name,
    description: '',
    pricePaise,
    diet: 'VEG',
    isAvailable: true,
    photoId: null,
  });
  let data: {
    restaurant: string;
    slug: string;
    table: string;
    isRoom: boolean;
    calledAt: string | null;
    popular: string[];
    categories: { id: string; name: string; dishes: ReturnType<typeof dish>[] }[];
    orders: Order[];
    totalPaise: number;
    canPayOnline?: boolean;
    paidOnlinePaise?: number;
  };

  beforeEach(() => {
    data = {
      restaurant: 'Saffron Court',
      slug: 'saffron-court',
      table: 'T1',
      isRoom: false,
      calledAt: null,
      popular: ['d2'],
      categories: [
        {
          id: 'c1',
          name: 'Breads',
          dishes: [dish('d1', 'Butter Naan', 6000), dish('d2', 'Tandoori Roti', 4000)],
        },
      ],
      orders: [],
      totalPaise: 0,
    };
    handlers = {
      'GET /guest/code': () => Response.json(data),
      'POST /guest/code/orders': () => Response.json({ id: 'o1' }, { status: 201 }),
    };
  });

  it('sends the chosen dishes and then shows the order', async () => {
    openPage('/t/code');
    await press('Add Butter Naan');
    await press('One more Butter Naan');
    await press('Add Tandoori Roti');
    await press(/View order \(3 dishes\).*₹160/);
    fireEvent.change(screen.getByLabelText(/^Note/), { target: { value: 'No salt' } });

    data = { ...data, orders: [order('NEW')], totalPaise: 12000 };
    await press('Send to the kitchen');
    expect(await screen.findByText('Your order is with the kitchen.')).toBeVisible();
    expect(screen.getByText('Sent to the kitchen')).toBeVisible();
    expect(screen.queryByRole('button', { name: /View order/ })).toBeNull();
    expect(sent).toEqual([
      {
        key: 'POST /guest/code/orders',
        body: {
          clientKey: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4/),
          note: 'No salt',
          totalPaise: 16000,
          items: [
            { dishId: 'd1', quantity: 2 },
            { dishId: 'd2', quantity: 1 },
          ],
        },
      },
    ]);
  });

  it('uses the same key for a retry, even after a reload, and a new one for a change', async () => {
    handlers['POST /guest/code/orders'] = () => fail(503, 'Try again.');
    const { unmount } = openPage('/t/code');
    await press('Add Butter Naan');
    await press(/View order/);
    await press('Send to the kitchen');
    expect(await screen.findByText('Try again.')).toBeVisible();
    unmount();

    openPage('/t/code');
    await press(/View order/);
    await press('Send to the kitchen');
    await screen.findByText('Try again.');
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /One more/ }),
    );
    await press('Send to the kitchen');
    await waitFor(() => expect(sent).toHaveLength(3));
    const keys = sent.map(({ body }) => body.clientKey);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('calls a waiter once', async () => {
    handlers['POST /guest/code/call'] = () => {
      data = { ...data, calledAt: new Date().toISOString() };
      return done();
    };
    openPage('/t/code');
    await press('Call a waiter');
    expect(await screen.findByText(/We’ve told a waiter/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Call a waiter' })).toBeNull();
  });

  it('opens the payment page once everything is served', async () => {
    data = { ...data, orders: [order('PREPARING')], totalPaise: 12600 };
    data = { ...data, canPayOnline: true, paidOnlinePaise: 0 };
    const page = openPage('/t/code');
    await screen.findByText('Being cooked');
    expect(screen.queryByRole('button', { name: /online/ })).toBeNull();
    page.unmount();

    data = { ...data, orders: [order('SERVED')] };
    handlers['POST /guest/code/pay'] = () =>
      Response.json({ url: 'https://pay.example.com/1' });
    openPage('/t/code');
    await press('Pay ₹126 online');
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('https://pay.example.com/1'));
  });

  it('thanks for a payment only when the API confirms it', async () => {
    handlers['POST /guest/code/payments/p1/check'] = () =>
      Response.json({ status: 'PAID', amountPaise: 12600 });
    openPage('/t/code?payment=p1');
    expect(await screen.findByText(/We have your payment of ₹126/)).toBeTruthy();
  });

  it('asks for a review after the visit, once', async () => {
    sessionStorage.setItem('cart code', JSON.stringify({ placedKey: 'k1' }));
    handlers['POST /guest/code/review'] = done;
    const page = openPage('/t/code');
    fireEvent.click(await screen.findByLabelText('4 stars'));
    await press('Send review');
    expect(await screen.findByText('Thank you for your review.')).toBeTruthy();
    expect(sent.at(-1)!.body).toEqual({ orderKey: 'k1', rating: 4, comment: '' });
    page.unmount();
    openPage('/t/code');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('How was it?')).toBeNull();
  });

  it('opens room service with the last digits of the phone number', async () => {
    data = { ...data, table: 'Room 101', isRoom: true };
    handlers['GET /room/wall'] = () =>
      Response.json({ restaurant: 'Saffron Court', room: '101' });
    handlers['POST /room/wall/enter'] = () => Response.json({ token: 'code' });
    openPage('/room/wall');
    fireEvent.change(await screen.findByLabelText('Last 4 digits'), {
      target: { value: '32a10' },
    });
    await press('See the menu');
    expect(await screen.findByText('Room 101')).toBeVisible();
    expect(sent.at(-1)).toEqual({
      key: 'POST /room/wall/enter',
      body: { digits: '3210' },
    });
  });

  it('marks the dishes guests order most', async () => {
    openPage('/t/code');
    const roti = (await screen.findByText('Tandoori Roti')).closest('li')!;
    expect(within(roti).getByText('Most ordered')).toBeVisible();
    expect(screen.getAllByText('Most ordered')).toHaveLength(1);
  });

  it('finds a dish by name and keeps what was already chosen', async () => {
    openPage('/t/code');
    await press('Add Butter Naan');
    const search = screen.getByRole('searchbox', { name: 'Search dishes' });
    fireEvent.change(search, { target: { value: 'roti' } });
    expect(screen.getByText('1 dish found')).toBeVisible();
    expect(screen.queryByText('Butter Naan')).toBeNull();
    await press('Add Tandoori Roti');
    expect(screen.getByRole('button', { name: /View order \(2 dishes\)/ })).toBeVisible();

    fireEvent.change(search, { target: { value: 'pizza' } });
    expect(screen.getByText(/No dish matches this/)).toBeVisible();
    await press('Show the whole menu');
    expect(screen.getByText('Butter Naan')).toBeVisible();
    expect(search).toHaveValue('');
  });

  it('leaves out a dish that sells out, as soon as the restaurant says so', async () => {
    openPage('/t/code');
    await press('Add Butter Naan');
    await press('Add Tandoori Roti');
    await press(/View order/);
    expect(streams[0]!.url).toBe('/api/guest/code/live');

    data.categories[0]!.dishes[0]!.isAvailable = false;
    act(() => streams[0]!.onmessage?.());
    expect(await screen.findByText(/not included: Butter Naan/)).toBeVisible();
    await press('Send to the kitchen');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toMatchObject({
      totalPaise: 4000,
      items: [{ dishId: 'd2', quantity: 1 }],
    });
  });

  it('explains a code that no longer works', async () => {
    handlers['GET /guest/code'] = () => fail(404, 'This QR code no longer works.');
    openPage('/t/code');
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer works');
  });
});

describe('The kitchen page', () => {
  let orders: (Order & { table: string; isRoom: boolean })[];
  beforeEach(() => {
    orders = [{ ...order('NEW', { note: 'No salt' }), table: 'T4', isRoom: false }];
    handlers = {
      'GET /auth/session': signedInAs('KITCHEN'),
      'GET /workspaces/kitchen': () => Response.json({ orders }),
      'PATCH /kitchen/orders/o1': done,
    };
  });

  it('shows waiting orders and moves them on', async () => {
    openPage('/kitchen');
    const ticket = await screen.findByRole('article', { name: 'Table T4, order 1' });
    expect(within(ticket).getByText('12 min')).toBeVisible();
    expect(within(ticket).getByText('No salt')).toBeVisible();
    orders = [{ ...orders[0]!, status: 'PREPARING' }];
    await press('Start cooking');
    expect(await screen.findByRole('button', { name: 'Ready to serve' })).toBeVisible();
    expect(sent).toEqual([
      { key: 'PATCH /kitchen/orders/o1', body: { status: 'PREPARING' } },
    ]);
  });

  it('keeps the orders on screen when the connection drops', async () => {
    openPage('/kitchen');
    await screen.findByRole('article');
    handlers['GET /workspaces/kitchen'] = () => fail(502, 'x');
    act(() => streams[0]!.onmessage?.());
    expect(await screen.findByText(/No connection/)).toBeVisible();
    expect(screen.getByRole('article')).toBeVisible();

    handlers['GET /workspaces/kitchen'] = () => Response.json({ orders });
    act(() => streams[0]!.onmessage?.());
    await waitFor(() => expect(screen.queryByText(/No connection/)).toBeNull());
  });
});

describe('The waiter page', () => {
  let bill: { id: string; totalPaise: number; orders: Order[] } | null;
  beforeEach(() => {
    bill = { id: 'b1', totalPaise: 12000, orders: [order('READY')] };
    handlers = {
      'GET /auth/session': signedInAs('WAITER'),
      'GET /workspaces/waiter': () =>
        Response.json({
          tables: [{ id: 't1', label: 'T1', seats: 4, reservations: [], bill }],
          rooms: [],
        }),
      'PATCH /waiter/orders/o1': done,
      'POST /waiter/bills/b1/close': done,
    };
  });

  it('serves an order, then takes the payment', async () => {
    openPage('/waiter');
    await screen.findByText('Ready to serve');
    expect(screen.queryByRole('button', { name: 'Bill and payment for T1' })).toBeNull();

    bill = { ...bill!, orders: [order('SERVED')] };
    await press('Mark as served');
    await press('Bill and payment for T1');
    expect(screen.getByRole('button', { name: 'Payment received' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('UPI'));
    bill = null;
    await press('Payment received');
    expect(await screen.findByText('Free, 4 seats')).toBeVisible();
    expect(sent).toEqual([
      { key: 'PATCH /waiter/orders/o1', body: { status: 'SERVED' } },
      {
        key: 'POST /waiter/bills/b1/close',
        body: { totalPaise: 12000, paymentMethod: 'UPI' },
      },
    ]);
  });

  it('asks before cancelling', async () => {
    openPage('/waiter');
    await press('Cancel order');
    expect(sent).toEqual([]);
    await press('Yes, cancel this order');
    await waitFor(() =>
      expect(sent).toEqual([
        { key: 'PATCH /waiter/orders/o1', body: { status: 'CANCELLED' } },
      ]),
    );
  });
});
