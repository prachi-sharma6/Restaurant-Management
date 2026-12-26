import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LoadFailed, Loading } from '../components/Feedback';
import { dangerButton, primaryButton } from '../components/form';
import { api } from '../lib/api';
import { type Change, useLoaded } from '../lib/useLoaded';
import { formatPrice } from '../menu/menu';
import { useAction } from '../orders/useAction';
import { GuestFrame } from '../reservations/GuestFrame';
import { ReviewForm } from '../reviews/ReviewForm';
import {
  countNights,
  formatDate,
  guestsText,
  nightsText,
  type Place,
  placeText,
} from '../rooms/rooms';

interface Stay {
  place: Place;
  roomLabel: string;
  roomTypeName: string;
  guestName: string;
  guests: number;
  checkIn: string;
  checkOut: string;
  totalPaise: number;
  cancelledAt: string | null;
  canCancel: boolean;
  /** Opens room service. Only set while the guest is staying. */
  orderToken: string | null;
  canReview: boolean;
}

const link =
  'flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4';

function Details({ token, stay, change }: { token: string; stay: Stay; change: Change }) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const { checkIn, checkOut, cancelledAt, place } = stay;

  const cancel = () =>
    run(() => change(() => api(`/stays/booking/${token}/cancel`, { method: 'POST' })));

  return (
    <>
      <div
        className={`rounded-xl border border-line bg-surface p-6 text-lg ${cancelledAt ? 'line-through' : ''}`}
      >
        <p className="font-display text-3xl font-bold text-leaf">
          {formatDate(checkIn)} to {formatDate(checkOut)}
        </p>
        <p className="mt-2 font-semibold break-words">
          {stay.roomTypeName}, room {stay.roomLabel}
        </p>
        <p className="break-words">
          {stay.guestName}, {guestsText(stay.guests)}
        </p>
        <p className="mt-4 flex flex-wrap justify-between gap-x-4 border-t border-line pt-4">
          <span>{nightsText(countNights(checkIn, checkOut))}, pay at the hotel</span>
          <span className="font-bold tabular-nums">{formatPrice(stay.totalPaise)}</span>
        </p>
      </div>
      {cancelledAt ? (
        <p role="status" className="mt-6 text-lg">
          This booking is cancelled.
        </p>
      ) : (
        <p className="mt-6 text-lg">
          Save this page’s address: it is the only way to see or cancel your booking.
        </p>
      )}
      {stay.orderToken && (
        <Link
          to={`/t/${stay.orderToken}`}
          className={`${primaryButton} mt-6 inline-flex items-center`}
        >
          Order food to your room
        </Link>
      )}
      {stay.canCancel && (
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirming ? cancel() : setConfirming(true))}
          className={`${dangerButton} mt-4 -ml-4`}
        >
          {confirming ? 'Yes, cancel my booking' : 'Cancel booking'}
        </button>
      )}
      {stay.canReview && (
        <ReviewForm
          title="How is your stay?"
          send={(json) => api(`/stays/booking/${token}/review`, { method: 'POST', json })}
        />
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <div className="mt-4">
        {!cancelledAt && (
          <Link to={`/book/${place.slug}`} className={link}>
            Book a table for dinner too
          </Link>
        )}
        <Link to="/stays" className={link}>
          Find another room
        </Link>
      </div>
    </>
  );
}

export function StayPage() {
  const { token = '' } = useParams();
  const { state, retry, change } = useLoaded<{ stay: Stay }>(
    `/stays/booking/${encodeURIComponent(token)}`,
  );
  const stay = state.status === 'ready' ? state.data.stay : undefined;

  return (
    <GuestFrame
      restaurant={stay && placeText(stay.place)}
      title={stay && !stay.cancelledAt ? 'Your room is booked' : 'Your booking'}
    >
      {state.status === 'loading' && <Loading />}
      {state.status === 'failed' && (
        <LoadFailed message={state.message} onRetry={retry} />
      )}
      {stay && <Details token={token} stay={stay} change={change} />}
    </GuestFrame>
  );
}
