import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LoadFailed, Loading } from '../components/Feedback';
import { dangerButton } from '../components/form';
import { api } from '../lib/api';
import { type Change, useLoaded } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';
import { formatDay, formatTime, peopleText } from '../reservations/format';
import { GuestFrame } from '../reservations/GuestFrame';

interface Reservation {
  guestName: string;
  people: number;
  startsAt: string;
  cancelledAt: string | null;
  restaurant: { name: string; slug: string };
}

interface DetailsProps {
  token: string;
  reservation: Reservation;
  change: Change;
}

function Details({ token, reservation, change }: DetailsProps) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const { guestName, people, startsAt, cancelledAt, restaurant } = reservation;

  const cancel = () =>
    run(() =>
      change(() => api(`/booking/reservations/${token}/cancel`, { method: 'POST' })),
    );

  return (
    <>
      <div className="rounded-xl border border-line bg-surface p-6">
        <p className={`text-lg ${cancelledAt ? 'line-through' : ''}`}>
          <span className="block font-display text-3xl font-bold text-leaf">
            {formatTime(startsAt)}
          </span>
          <span className="block font-semibold">{formatDay(startsAt)}</span>
          <span className="block break-words">
            {guestName}, {peopleText(people)}
          </span>
        </p>
      </div>
      {cancelledAt ? (
        <p role="status" className="mt-6 text-lg">
          This reservation is cancelled.
        </p>
      ) : (
        <>
          <p className="mt-6 text-lg">
            Your table is kept for 90 minutes. Save this page’s address: it is the only
            way to see or cancel your reservation.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => (confirming ? cancel() : setConfirming(true))}
            className={`${dangerButton} mt-4 -ml-4`}
          >
            {confirming ? 'Yes, cancel my reservation' : 'Cancel reservation'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <Link
        to={`/book/${restaurant.slug}`}
        className="mt-4 flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4"
      >
        Book another table
      </Link>
    </>
  );
}

export function ReservationPage() {
  const { token = '' } = useParams();
  const { state, retry, change } = useLoaded<{ reservation: Reservation }>(
    `/booking/reservations/${encodeURIComponent(token)}`,
  );
  const reservation = state.status === 'ready' ? state.data.reservation : undefined;
  const title =
    reservation && !reservation.cancelledAt ? 'Your table is booked' : 'Your reservation';

  return (
    <GuestFrame restaurant={reservation?.restaurant.name} title={title}>
      {state.status === 'loading' && <Loading />}
      {state.status === 'failed' && (
        <LoadFailed message={state.message} onRetry={retry} />
      )}
      {reservation && <Details token={token} reservation={reservation} change={change} />}
    </GuestFrame>
  );
}
