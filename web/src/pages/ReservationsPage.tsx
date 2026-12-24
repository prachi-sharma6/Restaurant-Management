import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { dangerButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';
import { formatDay, formatTime, peopleText } from '../reservations/format';

interface Reservation {
  id: string;
  tableLabel: string;
  guestName: string;
  phone: string;
  people: number;
  startsAt: string;
}

function ReservationRow({
  reservation,
  change,
}: {
  reservation: Reservation;
  change: Change;
}) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const { id, guestName, phone, people, startsAt, tableLabel } = reservation;

  const cancel = () =>
    run(() => change(() => api(`/reservations/${id}/cancel`, { method: 'POST' })));

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <p className="w-24 font-display text-2xl font-bold text-leaf">
          {formatTime(startsAt)}
        </p>
        <p className="min-w-0 flex-1 basis-52 text-lg">
          <span className="block font-semibold break-words">{guestName}</span>
          <span className="text-muted">
            {peopleText(people)}, table {tableLabel}
          </span>
        </p>
        <a
          href={`tel:${phone.replace(/[ -]/g, '')}`}
          className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4"
        >
          {phone}
        </a>
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirming ? cancel() : setConfirming(true))}
          aria-label={confirming ? undefined : `Cancel reservation of ${guestName}`}
          className={dangerButton}
        >
          {confirming ? 'Yes, cancel and free the table' : 'Cancel reservation'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-chili">
          {error}
        </p>
      )}
    </li>
  );
}

function ReservationList({
  reservations,
  change,
}: {
  reservations: Reservation[];
  change: Change;
}) {
  const { user } = useAuth();
  const address = `${window.location.origin}/book/${user?.restaurant?.slug}`;
  const days = new Map<string, Reservation[]>();
  for (const reservation of reservations) {
    const day = formatDay(reservation.startsAt);
    days.set(day, [...(days.get(day) ?? []), reservation]);
  }

  return (
    <>
      <p className="mb-8 max-w-2xl text-lg">
        Guests book at{' '}
        <a
          href={address}
          target="_blank"
          rel="noreferrer"
          className="font-semibold break-all text-leaf underline underline-offset-4"
        >
          {address}
        </a>
        . Each booking takes the smallest free table for 90 minutes.
      </p>
      {reservations.length === 0 && (
        <p className="text-lg text-muted">Nobody has booked yet.</p>
      )}
      {[...days].map(([day, list]) => (
        <section key={day} aria-label={day} className="mb-8">
          <h2 className="font-display text-2xl font-bold">{day}</h2>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface px-5">
            {list.map((reservation) => (
              <ReservationRow
                key={reservation.id}
                reservation={reservation}
                change={change}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function ReservationsPage() {
  return (
    <Workspace<{ reservations: Reservation[] }>
      path="/reservations"
      live="/live"
      title="Reservations"
    >
      {({ reservations }, change) => (
        <ReservationList reservations={reservations} change={change} />
      )}
    </Workspace>
  );
}
