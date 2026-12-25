import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { todayInIndia } from '../billing/billing';
import { niceTop, shortPrice, toBars } from '../billing/SalesChart';
import { presetsFor, withEnd } from './ReportsPage';

type Handler = (query: URLSearchParams) => Response;
let handlers: Record<string, Handler>;
let asked: string[];
let sent: { key: string; body: unknown }[];

beforeEach(() => {
  asked = [];
  sent = [];
  vi.stubGlobal(
    'EventSource',
    class {
      close() {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      const { pathname, search, searchParams } = new URL(path, 'http://x');
      const key = `${method} ${pathname.replace('/api', '')}`;
      asked.push(key + search);
      if (method !== 'GET') sent.push({ key, body: JSON.parse(body as string) });
      const missing = Response.json({ error: { message: key } }, { status: 404 });
      return handlers[key]?.(searchParams) ?? missing;
    }),
  );
});

const signedInAs = (role: string) => () =>
  Response.json({
    user: { id: 'u', name: 'Sam', role, restaurant: { id: 'r', name: 'Saffron Court' } },
  });
const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));
const done = () => new Response(null, { status: 204 });

const amounts = {
  subtotalPaise: 46000,
  discountPercent: 10,
  discountPaise: 4600,
  gstPercent: 5,
  cgstPaise: 1035,
  sgstPaise: 1035,
  roundOffPaise: 30,
  totalPaise: 43500,
};

describe('The receipt', () => {
  beforeEach(() => {
    handlers = {
      'GET /auth/session': signedInAs('WAITER'),
      'GET /bills/b1': () =>
        Response.json({
          ...amounts,
          number: '2026-27/0042',
          tableLabel: 'T1',
          closedAt: '2026-12-25T15:00:00Z',
          paymentMethod: 'UPI',
          sellerName: 'Saffron Court',
          sellerAddress: '12 Sample Lane',
          sellerGstin: '08AAAAA0000A1Z2',
          closedBy: 'Sam',
          items: [{ name: 'Naan', pricePaise: 6000, quantity: 3 }],
        }),
    };
  });

  it('shows everything a tax invoice needs, and prints', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    openPage('/receipt/b1');
    const paper = await screen.findByRole('article');
    for (const text of [
      'Tax invoice',
      '2026-27/0042',
      'GSTIN 08AAAAA0000A1Z2',
      '−₹46',
      'CGST 2.5%',
      '₹435',
      'Paid by UPI',
    ]) {
      expect(within(paper).getByText(text)).toBeVisible();
    }
    expect(within(paper).getAllByText('₹10.35')).toHaveLength(2);
    expect(within(paper).getByText(/25 Dec 2026/)).toHaveTextContent('8:30');
    await press('Print receipt');
    expect(print).toHaveBeenCalledOnce();
  });
});

describe('The billing page', () => {
  it('gives a discount, saves settings and finds older bills', async () => {
    const settings = {
      businessName: '',
      address: '',
      gstin: '',
      gstPercent: 0,
      waiterDiscountPercent: 10,
    };
    const open = [{ ...amounts, id: 'b1', tableLabel: 'T1', discountReason: 'Late' }];
    handlers = {
      'GET /auth/session': signedInAs('RESTAURANT_ADMIN'),
      'GET /billing': (query) =>
        Response.json({
          settings,
          open,
          paid: [],
          today: '2026-12-25',
          date: query.get('date') ?? '2026-12-25',
        }),
      'PUT /bills/b1/discount': done,
      'PUT /billing/settings': done,
    };
    openPage('/admin/billing');
    await press('Discount for T1');
    fireEvent.change(screen.getByLabelText('Discount in %'), { target: { value: '25' } });
    await press('Apply discount');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await press('GST and bill settings');
    fireEvent.change(screen.getByLabelText('GSTIN'), {
      target: { value: '27AAPFU0939F1ZV' },
    });
    fireEvent.change(screen.getByLabelText('GST on the bill'), {
      target: { value: '5' },
    });
    await press('Save');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent).toEqual([
      { key: 'PUT /bills/b1/discount', body: { percent: 25, reason: 'Late' } },
      {
        key: 'PUT /billing/settings',
        body: { ...settings, gstin: '27AAPFU0939F1ZV', gstPercent: 5 },
      },
    ]);

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-01' } });
    expect(await screen.findByText('Paid on Tue, 1 Dec')).toBeVisible();
  });
});

describe('The reports page', () => {
  const empty = {
    bills: 0,
    subtotalPaise: 0,
    discountPaise: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    roundOffPaise: 0,
    totalPaise: 0,
  };

  it('shows sales for the chosen time, and offers the same bills for Excel', async () => {
    const today = todayInIndia();
    handlers = {
      'GET /auth/session': signedInAs('RESTAURANT_ADMIN'),
      'GET /reports/sales': (query) => {
        const [from, to] = [query.get('from')!, query.get('to')!];
        if (from === to) {
          return Response.json({
            from,
            to,
            totals: empty,
            days: [],
            payments: [],
            dishes: [],
          });
        }
        return Response.json({
          from,
          to,
          totals: { ...amounts, bills: 2 },
          days: [{ date: to, bills: 2, totalPaise: 43500 }],
          payments: [{ method: 'UPI', bills: 2, totalPaise: 43500 }],
          dishes: [{ name: 'Naan', quantity: 7, salesPaise: 42000 }],
        });
      },
    };
    openPage('/admin/reports');
    expect(await screen.findByText('₹218')).toBeVisible();
    expect(screen.getByRole('row', { name: 'Naan 7 ₹420' })).toBeVisible();
    const month = presetsFor(today)['Last 30 days']!;
    expect(screen.getByRole('link', { name: /Excel/ })).toHaveAttribute(
      'href',
      `/api/reports/bills.csv?from=${month.from}&to=${month.to}`,
    );
    const chart = screen.getByRole('img', { name: /Sales chart/ });
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByText(/₹435, 2 bills/)).toBeInTheDocument();

    await press('Today');
    expect(await screen.findByText(/No bills were paid/)).toBeVisible();
    expect(asked.at(-1)).toBe(`GET /reports/sales?from=${today}&to=${today}`);
  });

  it('keeps the chosen days possible', () => {
    const range = { from: '2026-12-01', to: '2026-12-25' };
    expect(withEnd(range, 'to', '2026-11-20')).toEqual({
      from: '2026-11-20',
      to: '2026-11-20',
    });
    expect(withEnd(range, 'from', '2024-01-01')).toEqual({
      from: '2024-01-01',
      to: '2024-12-31',
    });
    expect(presetsFor('2027-01-15')['Last month']).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('shows days without sales, and months when there are many days', () => {
    const sales = [{ date: '2026-12-02', bills: 1, totalPaise: 100 }];
    const week = toBars(sales, '2026-12-01', '2026-12-07');
    expect(week.map(({ totalPaise }) => totalPaise)).toEqual([0, 100, 0, 0, 0, 0, 0]);
    const year = toBars(sales, '2026-01-01', '2026-12-31');
    expect(year).toHaveLength(12);
    expect(year.at(-1)).toMatchObject({ label: 'Dec 2026', bills: 1 });
    expect(niceTop(43500_00)).toBe(50_000_00);
    expect(niceTop(0)).toBe(100_00);
    expect(shortPrice(1_50_000_00)).toBe('₹1.5L');
  });
});
