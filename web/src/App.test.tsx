import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const waiter = {
  id: '1',
  name: 'Rohan Das',
  role: 'WAITER',
  restaurant: { id: 'r1', name: 'Saffron Court' },
};
const tables = {
  tables: [{ id: 't1', label: 'T1', seats: 4, reservations: [] }],
  rooms: [],
};

type Reply = { status?: number; body?: unknown };
let replies: Record<string, Reply>;

const failure = (status: number, message: string): Reply => ({
  status,
  body: { error: { message } },
});

beforeEach(() => {
  replies = {
    '/api/auth/session': { body: { user: null } },
    '/api/auth/login': { body: { user: waiter } },
    '/api/auth/logout': { status: 204 },
    '/api/workspaces/waiter': { body: tables },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      const { status = 200, body } = replies[path] ?? { status: 404, body: {} };
      return new Response(body === undefined ? null : JSON.stringify(body), { status });
    }),
  );
});

const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const submitLogin = () => {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'a@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe('Signing in', () => {
  it('sends visitors to the login page, then to the page for their role', async () => {
    openPage('/waiter');
    expect(await screen.findByRole('heading', { name: 'Staff sign in' })).toBeVisible();

    submitLogin();
    expect(await screen.findByRole('heading', { name: 'Tables' })).toBeVisible();
    expect(await screen.findByText('T1')).toBeVisible();
    expect(screen.getByText('Saffron Court')).toBeVisible();
  });

  it('explains a failure and lets the person try again', async () => {
    replies['/api/auth/login'] = failure(401, 'The email or password is not correct.');
    openPage('/login');
    await screen.findByLabelText('Email');
    submitLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent('not correct');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });
});

describe('While signed in', () => {
  beforeEach(() => {
    replies['/api/auth/session'] = { body: { user: waiter } };
  });

  it("does not show another role's page or ask the API for it", async () => {
    openPage('/admin');
    expect(await screen.findByText('This page isn’t for your role')).toBeVisible();
    expect(fetch).not.toHaveBeenCalledWith('/api/workspaces/admin', expect.anything());
  });

  it('returns to the login page with a reason when the session ends', async () => {
    replies['/api/workspaces/waiter'] = failure(401, 'Sign in to continue.');
    openPage('/waiter');
    expect(await screen.findByText(/Your session ended/)).toBeVisible();
  });

  it('signs out', async () => {
    openPage('/waiter');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Staff sign in' })).toBeVisible();
    expect(screen.queryByText(/Your session ended/)).not.toBeInTheDocument();
  });

  it('says so when signing out failed', async () => {
    replies['/api/auth/logout'] = failure(500, 'Something went wrong.');
    openPage('/waiter');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You are still signed in');
  });

  it('can load a page again after a problem', async () => {
    replies['/api/workspaces/waiter'] = failure(500, 'Something went wrong.');
    openPage('/waiter');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    replies['/api/workspaces/waiter'] = { body: tables };
    fireEvent.click(retry);
    expect(await screen.findByText('T1')).toBeVisible();
  });
});
