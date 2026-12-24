import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StatusPage } from './StatusPage';

const healthy = async () =>
  Response.json({ api: 'connected', database: 'connected' }, { status: 200 });
const databaseOffline = async () =>
  Response.json({ api: 'connected', database: 'offline' }, { status: 503 });

const statusOf = (service: string) =>
  screen.getByText(service, { selector: 'dt' }).nextElementSibling;

describe('Status page', () => {
  it('shows when everything is connected', async () => {
    vi.stubGlobal('fetch', vi.fn(healthy));
    render(<StatusPage />);
    await waitFor(() => expect(statusOf('Database')).toHaveTextContent('Connected'));
    expect(statusOf('API')).toHaveTextContent('Connected');
  });

  it('tells a database problem apart from an API problem', async () => {
    vi.stubGlobal('fetch', vi.fn(databaseOffline));
    render(<StatusPage />);
    expect(await screen.findByText(/can’t reach the database/)).toBeInTheDocument();
    expect(statusOf('API')).toHaveTextContent('Connected');
    expect(statusOf('Database')).toHaveTextContent('Offline');
  });

  it('explains when the API is offline and recovers after checking again', async () => {
    const fetchMock = vi.fn(healthy).mockRejectedValueOnce(new TypeError('Failed'));
    vi.stubGlobal('fetch', fetchMock);
    render(<StatusPage />);

    expect(await screen.findByText(/isn’t answering/)).toBeInTheDocument();
    expect(statusOf('Database')).toHaveTextContent('Unknown');

    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(statusOf('API')).toHaveTextContent('Connected'));
    expect(screen.queryByText(/isn’t answering/)).not.toBeInTheDocument();
  });
});
