import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { Category } from '../menu/menu';

const admin = {
  id: '1',
  name: 'Asha',
  role: 'RESTAURANT_ADMIN',
  restaurant: { id: 'r1', name: 'Saffron Court' },
};
let menu: Category[];
let failures: Record<string, { status: number; message: string }>;
let sent: { method: string; path: string; body: unknown }[];

beforeEach(() => {
  menu = [
    {
      id: 'c1',
      name: 'Breads',
      dishes: [
        {
          id: 'd1',
          categoryId: 'c1',
          name: 'Butter Naan',
          description: '',
          pricePaise: 6050,
          diet: 'VEG',
          isAvailable: true,
          photoId: null,
        },
      ],
    },
  ];
  failures = {};
  sent = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      const key = `${method} ${path}`;
      if (method !== 'GET') {
        sent.push({
          method: method!,
          path,
          body: typeof body === 'string' ? JSON.parse(body) : body,
        });
      }
      const failure = failures[key];
      if (failure) {
        return Response.json({ error: failure }, { status: failure.status });
      }
      if (path === '/api/auth/session') return Response.json({ user: admin });
      if (key === 'GET /api/menu') return Response.json({ categories: menu });
      if (method === 'POST') return Response.json({ id: 'new' }, { status: 201 });
      return new Response(null, { status: 204 });
    }),
  );
});

const openMenu = async () => {
  render(
    <MemoryRouter initialEntries={['/admin/menu']}>
      <App />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Breads' });
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const dialogClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

const fillNewDish = () => {
  press('Add a dish to Breads');
  type('Name', 'Garlic Naan');
  type('Price in ₹', '1.15');
  fireEvent.click(screen.getByRole('radio', { name: 'Veg' }));
};

describe('The menu page', () => {
  it('shows dishes with their price and type', async () => {
    await openMenu();
    const row = screen.getByRole('heading', { name: /Butter Naan/ }).closest('li')!;
    expect(within(row).getByText('₹60.50')).toBeVisible();
    expect(within(row).getByRole('img', { name: 'Veg' })).toBeVisible();
  });

  it('marks a dish as sold out', async () => {
    await openMenu();
    menu[0]!.dishes[0]!.isAvailable = false;
    fireEvent.click(screen.getByRole('switch', { name: 'Butter Naan is available' }));
    expect(await screen.findByText('Sold out')).toBeVisible();
    expect(sent).toEqual([
      { method: 'PATCH', path: '/api/menu/dishes/d1', body: { isAvailable: false } },
    ]);
  });

  it('says so when a dish could not be changed', async () => {
    failures['PATCH /api/menu/dishes/d1'] = { status: 404, message: 'It is gone.' };
    await openMenu();
    fireEvent.click(screen.getByRole('switch'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Butter Naan was not');
    expect(screen.getByRole('switch')).toBeChecked();
  });

  it('adds a dish with an exact price', async () => {
    await openMenu();
    fillNewDish();
    press('Save');
    await dialogClosed();
    expect(sent).toEqual([
      {
        method: 'POST',
        path: '/api/menu/dishes',
        body: {
          name: 'Garlic Naan',
          description: '',
          categoryId: 'c1',
          diet: 'VEG',
          pricePaise: 115,
        },
      },
    ]);
  });

  it('explains a wrong price without sending it', async () => {
    await openMenu();
    fillNewDish();
    type('Price in ₹', '12,5');
    press('Save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a price');
    expect(sent).toEqual([]);
  });

  it('does not add a dish twice when only its photo failed', async () => {
    failures['PUT /api/menu/dishes/new/photo'] = { status: 400, message: 'Bad photo.' };
    await openMenu();
    fillNewDish();
    const file = new File(['x'], 'naan.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText(/^Photo/), { target: { files: [file] } });
    press('Save');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bad photo.');

    failures = {};
    press('Save');
    await dialogClosed();
    expect(sent.map(({ method }) => method)).toEqual(['POST', 'PUT', 'PATCH', 'PUT']);
  });

  it('asks before deleting', async () => {
    await openMenu();
    press('Edit Butter Naan');
    press('Delete dish');
    expect(sent).toEqual([]);
    press('Yes, delete it');
    await dialogClosed();
    expect(sent).toMatchObject([{ method: 'DELETE', path: '/api/menu/dishes/d1' }]);
  });

  it('keeps a category form open when it is refused', async () => {
    failures['DELETE /api/menu/categories/c1'] = { status: 409, message: 'Move them.' };
    await openMenu();
    press('Edit category Breads');
    press('Delete category');
    press('Yes, delete it');
    expect(await screen.findByRole('alert')).toHaveTextContent('Move them.');
    expect(screen.getByLabelText('Name')).toHaveValue('Breads');
  });

  it('returns to the login page when the session has ended', async () => {
    failures['PATCH /api/menu/dishes/d1'] = { status: 401, message: 'Sign in.' };
    await openMenu();
    fireEvent.click(screen.getByRole('switch'));
    expect(await screen.findByText(/Your session ended/)).toBeVisible();
  });
});
