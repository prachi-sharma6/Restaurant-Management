import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

let answers: Record<string, () => Response>;
let sent: string[];

beforeEach(() => {
  sent = [];
  answers = {
    '/api/auth/session': () => Response.json({ user: null }),
    '/api/demo': () =>
      Response.json({
        demo: {
          nextResetAt: new Date(Date.now() + 60_000).toISOString(),
          guestPath: '/t/code',
          roomPath: '/room/code',
          roomDigits: '0000',
          bookingPath: '/book/saffron-court',
          restaurantPath: '/r/saffron-court',
        },
      }),
    '/api/workspaces/kitchen': () => Response.json({ orders: [] }),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { body }: RequestInit) => {
      if (body) sent.push(`${path} ${body as string}`);
      return (
        answers[path]?.() ??
        Response.json({ error: { message: 'Not possible' } }, { status: 500 })
      );
    }),
  );
});
const openLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  );

describe('The public demo', () => {
  it('opens a role with one click', async () => {
    answers['/api/demo/sign-in'] = () =>
      Response.json({
        user: { id: '1', name: 'Imran', role: 'KITCHEN', restaurant: null },
      });
    openLogin();
    const guest = await screen.findByRole('link', { name: 'Order as a guest' });
    expect(guest).toHaveAttribute('href', '/t/code');
    fireEvent.click(screen.getByRole('button', { name: 'Kitchen' }));
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeVisible();
    expect(sent).toEqual(['/api/demo/sign-in {"role":"KITCHEN"}']);
    // The warning stays on every page.
    expect(screen.getByText(/don’t enter real details/)).toBeVisible();
  });

  it('says why a role could not be opened', async () => {
    openLogin();
    fireEvent.click(await screen.findByRole('button', { name: 'Waiter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not possible');
    expect(screen.getByRole('button', { name: 'Waiter' })).toBeEnabled();
  });

  it.each([
    ['this is not the demo', () => Response.json({ demo: null })],
    ['the question fails', () => Response.json({}, { status: 500 })],
  ])('shows nothing extra when %s', async (_name, answer) => {
    answers['/api/demo'] = answer;
    openLogin();
    expect(await screen.findByRole('heading', { name: 'Staff sign in' })).toBeVisible();
    expect(screen.queryByText('Try the demo')).toBeNull();
    expect(screen.queryByText(/don’t enter real details/)).toBeNull();
  });
});
