import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle, primaryButton } from '../components/form';
import { useDemo } from '../demo/DemoContext';
import { api } from '../lib/api';
import { useLoaded } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';
import { GuestFrame } from '../reservations/GuestFrame';

function EnterForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const demo = useDemo();
  const { busy, error, run } = useAction();
  const [digits, setDigits] = useState('');

  const enter = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const path = `/room/${encodeURIComponent(token)}/enter`;
      const stay = await api<{ token: string }>(path, {
        method: 'POST',
        json: { digits },
      });
      await navigate(`/t/${stay.token}`);
    });
  };

  return (
    <form onSubmit={enter}>
      <p className="text-lg">
        Order food and drinks to your room. To check that it’s you, enter the last 4
        digits of the phone number you booked with.
      </p>
      {demo?.roomPath === `/room/${token}` && (
        <p className="mt-4 rounded-lg bg-saffron-soft p-4 text-lg">
          In this demo, type <strong>{demo.roomDigits}</strong>.
        </p>
      )}
      <label className="mt-6 block font-semibold">
        Last 4 digits
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required
          pattern="[0-9]{4}"
          maxLength={4}
          title="4 digits, such as 3210"
          value={digits}
          onChange={(event) => setDigits(event.target.value.replace(/\D/g, ''))}
          className={`${inputStyle} mt-1.5 text-2xl tracking-widest tabular-nums`}
        />
      </label>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={`${primaryButton} mt-6 w-full`}>
        {busy ? 'Checking…' : 'See the menu'}
      </button>
    </form>
  );
}

/** Where the QR code in a hotel room leads. */
export function RoomPage() {
  const { token = '' } = useParams();
  const { state, retry } = useLoaded<{ restaurant: string; room: string }>(
    `/room/${encodeURIComponent(token)}`,
  );
  return (
    <GuestFrame
      restaurant={state.status === 'ready' ? state.data.restaurant : undefined}
      title={state.status === 'ready' ? `Room ${state.data.room}` : 'Room service'}
    >
      {state.status === 'loading' && <Loading />}
      {state.status === 'failed' && (
        <LoadFailed message={state.message} onRetry={retry} />
      )}
      {state.status === 'ready' && <EnterForm token={token} />}
    </GuestFrame>
  );
}
