import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const admin = {
  id: 'p1',
  name: 'Asha Verma',
  role: 'RESTAURANT_ADMIN',
  restaurant: { id: 'r1', name: 'Saffron Court' },
};
const staff = [
  { ...admin, email: 'asha@example.com', isActive: true },
  {
    id: 'p2',
    name: 'Rohan Das',
    role: 'WAITER',
    email: 'rohan@example.com',
    isActive: true,
  },
];
const tables = [{ id: 't1', label: 'T1', seats: 4 }];
let sent: [string, unknown][];
let refusal: string | null;

beforeEach(() => {
  sent = [];
  refusal = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      if (method !== 'GET') {
        sent.push([`${method} ${path}`, body ? JSON.parse(body as string) : null]);
        return refusal
          ? Response.json({ error: { message: refusal } }, { status: 409 })
          : new Response(null, { status: 204 });
      }
      return Response.json({ user: admin, staff, tables });
    }),
  );
});

const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const press = async (name: string) =>
  fireEvent.click(await screen.findByRole('button', { name }));
const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const dialogClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('The tables page', () => {
  it('adds a table', async () => {
    openPage('/admin/tables');
    await press('Add table');
    type(/^Name/, 'T2');
    type('Seats', '6');
    await press('Save');
    await dialogClosed();
    expect(sent).toEqual([['POST /api/tables', { label: 'T2', seats: 6 }]]);
  });

  it('asks before deleting and explains a refusal', async () => {
    refusal = 'This table is in use.';
    openPage('/admin/tables');
    await press('Edit T1');
    await press('Delete table');
    expect(sent).toEqual([]);
    await press('Yes, delete it');
    expect(await screen.findByRole('alert')).toHaveTextContent('in use');
    expect(sent).toEqual([['DELETE /api/tables/t1', null]]);
  });
});

describe('The staff page', () => {
  it('offers no changes to admin accounts', async () => {
    openPage('/admin/staff');
    const own = (await screen.findByRole('heading', { name: 'Asha Verma' })).closest(
      'li',
    )!;
    expect(within(own).queryAllByRole('button')).toEqual([]);
    expect(within(own).queryByRole('switch')).toBeNull();
  });

  it('adds a kitchen account', async () => {
    openPage('/admin/staff');
    await press('Add staff');
    type('Name', 'Tara');
    type('Role', 'KITCHEN');
    type('Email', 'tara@example.com');
    type(/^First password/, 'long-enough-phrase');
    await press('Save');
    await dialogClosed();
    const person = { name: 'Tara', role: 'KITCHEN', email: 'tara@example.com' };
    expect(sent).toEqual([
      ['POST /api/staff', { ...person, password: 'long-enough-phrase' }],
    ]);
  });

  it('turns an account off and sets a new password', async () => {
    openPage('/admin/staff');
    fireEvent.click(await screen.findByRole('switch', { name: 'Rohan Das can sign in' }));
    await waitFor(() =>
      expect(sent).toEqual([['PATCH /api/staff/p2', { isActive: false }]]),
    );
    await press('New password for Rohan Das');
    type(/^New password ?At least/, 'another-phrase');
    await press('Save');
    await dialogClosed();
    expect(sent.at(-1)).toEqual([
      'PUT /api/staff/p2/password',
      { password: 'another-phrase' },
    ]);
  });
});
