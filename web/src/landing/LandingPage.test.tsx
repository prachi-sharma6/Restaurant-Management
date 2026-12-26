import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const demo = {
  nextResetAt: new Date(Date.now() + 60_000).toISOString(),
  guestPath: '/t/code',
  roomPath: '/room/code',
  roomDigits: '0000',
  bookingPath: '/book/saffron-court',
  restaurantPath: '/r/saffron-court',
};
const cook = { id: '1', name: 'Imran', role: 'KITCHEN', restaurant: null };
let answers: Record<string, unknown>;

beforeEach(() => {
  answers = {
    '/api/auth/session': { user: null },
    '/api/demo': { demo: null },
    '/api/demo/sign-in': { user: cook },
    '/api/workspaces/kitchen': { orders: [] },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => Response.json(answers[path])),
  );
});

const open = async () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: /Tap the thali/ });
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('The start page', () => {
  it('carries the chosen dishes from the thali to the paid bill', async () => {
    await open();
    press('Palak Paneer');
    press('Gulab Jamun');
    // Butter Naan was already chosen: ₹59 + ₹99, on the ticket and on the bill.
    expect(screen.getAllByText('₹158')).toHaveLength(2);

    const phone = screen.getByRole('status');
    press('Send to the kitchen');
    expect(within(phone).getByText('Sent to the kitchen')).toBeVisible();
    press('Start cooking');
    expect(within(phone).getByText('Being cooked')).toBeVisible();
    press('Ready to serve');
    press('Mark as served');
    press('Payment received');
    expect(screen.getByText('Paid')).toBeVisible();
    // It is only a taste of the app: no order reaches the API.
    expect(
      vi
        .mocked(fetch)
        .mock.calls.map(([path]) => path)
        .sort(),
    ).toEqual(['/api/auth/session', '/api/demo']);

    press('Order something else');
    expect(within(phone).getByText('Not sent yet')).toBeVisible();
  });

  it('can’t send an empty order', async () => {
    await open();
    press('Palak Paneer');
    press('Butter Naan');
    expect(screen.getByRole('button', { name: 'Send to the kitchen' })).toBeDisabled();
  });

  it('offers the live demo only where there is one', async () => {
    await open();
    expect(screen.queryByText('Try the demo')).toBeNull();
    expect(screen.getByRole('link', { name: 'Staff sign in' })).toBeVisible();
  });

  it('opens a role of the live demo', async () => {
    answers['/api/demo'] = { demo };
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Kitchen' }));
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeVisible();
  });

  it('leads people who are signed in to their own page', async () => {
    answers['/api/auth/session'] = { user: cook };
    await open();
    expect(screen.getByRole('link', { name: 'Open Kitchen' })).toHaveAttribute(
      'href',
      '/kitchen',
    );
  });
});
