import { type SubmitEvent, useRef } from 'react';
import { useNavigate } from 'react-router';
import { EmailField, emailFrom } from '../components/EmailField';
import { Dialog } from '../components/Dialog';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { api } from '../lib/api';
import { newKey } from '../lib/newKey';
import type { Change } from '../lib/useLoaded';
import { formatPrice } from '../menu/menu';
import { useAction } from '../orders/useAction';
import {
  countNights,
  formatDate,
  type FreeRoom,
  guestsText,
  mixedPrices,
  nightsText,
  placeText,
  samePrice,
} from './rooms';

interface BookRoomDialogProps {
  room: FreeRoom;
  checkIn: string;
  checkOut: string;
  guests: number;
  sendsEmail: boolean;
  change: Change;
  onClose: () => void;
}

export function BookRoomDialog({
  room,
  checkIn,
  checkOut,
  guests,
  sendsEmail,
  change,
  onClose,
}: BookRoomDialogProps) {
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  // The same details keep their key, so a retry after a lost answer books once.
  const sent = useRef({ details: '', key: '' });
  const nights = countNights(checkIn, checkOut);
  const nightPrice = samePrice(room, nights);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const details = {
      checkIn,
      checkOut,
      guests,
      totalPaise: room.totalPaise,
      guestName: form.get('guestName'),
      phone: form.get('phone'),
      email: emailFrom(form),
    };
    const text = JSON.stringify(details);
    if (sent.current.details !== text) sent.current = { details: text, key: newKey() };
    const json = { ...details, clientKey: sent.current.key };
    void run(async () => {
      let token = '';
      await change(async () => {
        ({ token } = await api<{ token: string }>(`/stays/rooms/${room.id}`, {
          method: 'POST',
          json,
        }));
      });
      await navigate(`/stay/${token}`);
    });
  };

  return (
    <Dialog title={room.name} busy={busy} onClose={onClose}>
      <p className="mt-1 text-lg text-muted">{placeText(room.place)}</p>
      <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-line bg-surface p-5 text-lg">
        <div>
          <dt className="text-base text-muted">Check-in</dt>
          <dd className="font-semibold">{formatDate(checkIn)}</dd>
        </div>
        <div>
          <dt className="text-base text-muted">Check-out</dt>
          <dd className="font-semibold">{formatDate(checkOut)}</dd>
        </div>
        <div className="col-span-2 flex flex-wrap justify-between gap-x-4 border-t border-line pt-4">
          <dt>
            {nightPrice
              ? `${nightsText(nights)} × ${formatPrice(nightPrice)}`
              : `${nightsText(nights)}, ${mixedPrices(room)}`}
            <span className="block text-base text-muted">{guestsText(guests)}</span>
          </dt>
          <dd className="font-display text-3xl font-bold text-leaf tabular-nums">
            {formatPrice(room.totalPaise)}
          </dd>
        </div>
      </dl>
      <form onSubmit={submit}>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="block font-semibold">
            Your name
            <input
              name="guestName"
              autoComplete="name"
              required
              maxLength={80}
              className={inputStyle}
            />
          </label>
          <label className="block font-semibold">
            Phone number
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              maxLength={20}
              className={inputStyle}
            />
          </label>
        </div>
        {sendsEmail && <EmailField />}
        <p className="mt-4">
          Pay at the hotel. You can cancel here for free until the day before you arrive.
        </p>
        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-chili-soft p-4 text-chili">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'Booking…' : 'Book this room'}
          </button>
          <button type="button" disabled={busy} onClick={onClose} className={quietButton}>
            Back
          </button>
        </div>
      </form>
    </Dialog>
  );
}
