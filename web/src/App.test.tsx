import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

const healthy = () => Promise.resolve(Response.json({ status: 'ok' }));

describe('Start page', () => {
  it('shows when the API is connected', async () => {
    vi.stubGlobal('fetch', vi.fn(healthy));
    render(<App />);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
  });

  it('explains when the API is offline and recovers after checking again', async () => {
    const fetchMock = vi.fn(healthy).mockRejectedValueOnce(new TypeError('Failed'));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(await screen.findByText('Offline')).toBeInTheDocument();
    expect(screen.getByText(/isn’t answering/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.queryByText(/isn’t answering/)).not.toBeInTheDocument();
  });
});
