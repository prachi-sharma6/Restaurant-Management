import { type SubmitEvent, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { EmailField, emailFrom } from '../components/EmailField';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle, primaryButton } from '../components/form';
import { api } from '../lib/api';
import { newKey } from '../lib/newKey';
import { type Change, useLoaded } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';
import { formatDay, formatTime, peopleText } from '../reservations/format';
import { GuestFrame } from '../reservations/GuestFrame';

interface Times {
  restaurant: string;
  firstDate: string;
  lastDate: string;
  maxPeople: number;
  date: string;
  people: number;
  sendsEmail: boolean;
  times: { startsAt: string; isFree: boolean }[];
}
interface Wanted {
  date: string;
  people: number;
}

interface BookingFormProps {
  slug: string;
  data: Times;
  wanted: Wanted;
  onWanted: (wanted: Wanted) => void;
  change: Change;
}

function BookingForm({ slug, data, wanted, onWanted, change }: BookingFormProps) {
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const [chosen, setChosen] = useState('');
  // The same details keep their key, so a retry after a lost answer books once.
  const sent = useRef({ details: '', key: '' });

  // The answer for another date may still be on its way.
  const isCurrent = data.date === wanted.date && data.people === wanted.people;
  const startsAt = data.times.find(
    (time) => time.startsAt === chosen && time.isFree,
  )?.startsAt;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const details = {
      startsAt,
      people: wanted.people,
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
        const path = `/booking/restaurants/${encodeURIComponent(slug)}/reservations`;
        ({ token } = await api<{ token: string }>(path, { method: 'POST', json }));
      });
      await navigate(`/reservation/${token}`);
    });
  };

  return (
    <form onSubmit={submit}>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block font-semibold">
          Date
          <input
            type="date"
            required
            min={data.firstDate}
            max={data.lastDate}
            value={wanted.date}
            onChange={(event) => onWanted({ ...wanted, date: event.target.value })}
            className={inputStyle}
          />
        </label>
        <label className="block font-semibold">
          How many people
          <select
            value={wanted.people}
            onChange={(event) =>
              onWanted({ ...wanted, people: Number(event.target.value) })
            }
            className={inputStyle}
          >
            {Array.from({ length: data.maxPeople }, (_, index) => (
              <option key={index} value={index + 1}>
                {peopleText(index + 1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-muted">For a larger group, please call the restaurant.</p>

      <fieldset className="mt-7">
        <legend className="font-semibold">Time</legend>
        {!isCurrent && <p className="mt-2 text-lg text-muted">Looking for tables…</p>}
        {isCurrent && !data.times.some(({ isFree }) => isFree) && (
          <p className="mt-2 text-lg">
            No tables are free on this date. Try another one.
          </p>
        )}
        {isCurrent && (
          <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {data.times
              .filter(({ isFree }) => isFree)
              .map((time) => (
                <label
                  key={time.startsAt}
                  className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-muted/60 bg-white font-semibold tabular-nums has-checked:border-leaf has-checked:bg-leaf has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf"
                >
                  <input
                    type="radio"
                    name="time"
                    required
                    checked={chosen === time.startsAt}
                    onChange={() => setChosen(time.startsAt)}
                    className="sr-only"
                  />
                  {formatTime(time.startsAt)}
                </label>
              ))}
          </div>
        )}
      </fieldset>

      <div className="mt-7 grid gap-5 sm:grid-cols-2">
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
      {data.sendsEmail && <EmailField />}
      <p className="mt-2 text-muted">
        Only the restaurant sees these, to reach you about your table.
      </p>

      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !isCurrent || !startsAt}
        className={`${primaryButton} mt-7 w-full py-2.5 disabled:cursor-not-allowed`}
      >
        {startsAt && isCurrent
          ? `Book ${formatDay(startsAt)}, ${formatTime(startsAt)}`
          : 'Choose a time'}
      </button>
    </form>
  );
}

export function BookingPage() {
  const { slug = '' } = useParams();
  const [wanted, setWanted] = useState<Wanted>();
  const query = wanted
    ? `?${new URLSearchParams({ ...wanted, people: `${wanted.people}` })}`
    : '';
  const { state, retry, change } = useLoaded<Times>(
    `/booking/restaurants/${encodeURIComponent(slug)}${query}`,
  );
  const restaurant = state.status === 'ready' ? state.data.restaurant : undefined;

  return (
    <GuestFrame
      restaurant={
        restaurant && (
          <Link
            to={`/r/${slug}`}
            className="underline underline-offset-4 hover:decoration-2 focus-visible:outline-white"
          >
            {restaurant}
          </Link>
        )
      }
      title="Book a table"
    >
      {state.status === 'loading' && <Loading />}
      {state.status === 'failed' && (
        <LoadFailed message={state.message} onRetry={retry} />
      )}
      {state.status === 'ready' && state.data.maxPeople === 0 && (
        <p className="text-lg">This restaurant doesn’t take reservations yet.</p>
      )}
      {state.status === 'ready' && state.data.maxPeople > 0 && (
        <BookingForm
          slug={slug}
          data={state.data}
          wanted={wanted ?? state.data}
          // Clearing the date field gives an empty one, which is not a date to look for.
          onWanted={({ date, people }) => date && setWanted({ date, people })}
          change={change}
        />
      )}
    </GuestFrame>
  );
}
