import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Brand } from '../components/Brand';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { type Change, useLoaded } from '../lib/useLoaded';
import { formatPrice } from '../menu/menu';
import { BookRoomDialog } from '../rooms/BookRoomDialog';
import { RoomPicture } from '../rooms/RoomPicture';
import {
  addDays,
  AMENITIES,
  type Amenity,
  countNights,
  formatDate,
  type FreeRoom,
  guestsText,
  mixedPrices,
  nightsText,
  placeText,
  samePrice,
} from '../rooms/rooms';

interface Search {
  checkIn: string;
  checkOut: string;
  guests: number;
}
interface Results extends Search {
  firstDate: string;
  lastDate: string;
  maxGuests: number;
  sendsEmail: boolean;
  rooms: FreeRoom[];
}

const MAX_NIGHTS = 30;

function SearchBar({
  data,
  search,
  onSearch,
}: {
  data: Results;
  search: Search;
  onSearch: (search: Search) => void;
}) {
  const { checkIn, checkOut, guests } = search;

  // Moving the arrival keeps the length of the stay, so the dates always make sense.
  const arriveOn = (date: string) => {
    if (!date) return;
    const leave = addDays(date, countNights(checkIn, checkOut));
    onSearch({
      ...search,
      checkIn: date,
      checkOut: leave > data.lastDate ? data.lastDate : leave,
    });
  };

  return (
    <div className="grid gap-4 rounded-2xl bg-surface p-5 text-ink shadow-lg sm:grid-cols-3">
      <label className="block font-semibold">
        Check-in
        <input
          type="date"
          required
          min={data.firstDate}
          max={addDays(data.lastDate, -1)}
          value={checkIn}
          onChange={(event) => arriveOn(event.target.value)}
          className={inputStyle}
        />
      </label>
      <label className="block font-semibold">
        Check-out
        <input
          type="date"
          required
          min={addDays(checkIn, 1)}
          max={addDays(checkIn, MAX_NIGHTS)}
          value={checkOut}
          onChange={({ target }) =>
            target.value && onSearch({ ...search, checkOut: target.value })
          }
          className={inputStyle}
        />
      </label>
      <label className="block font-semibold">
        Guests
        <select
          value={guests}
          onChange={(event) =>
            onSearch({ ...search, guests: Number(event.target.value) })
          }
          className={inputStyle}
        >
          {Array.from({ length: data.maxGuests }, (_, index) => (
            <option key={index} value={index + 1}>
              {guestsText(index + 1)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function RoomCard({
  room,
  nights,
  onChoose,
}: {
  room: FreeRoom;
  nights: number;
  onChoose: () => void;
}) {
  const { name, place, roomsLeft, amenities, sleeps } = room;
  const isFull = roomsLeft === 0;
  const nightPrice = samePrice(room, nights);
  return (
    <li className="overflow-hidden rounded-2xl border border-line bg-surface sm:grid sm:grid-cols-[15rem_1fr] xl:grid-cols-[20rem_1fr]">
      <div className={`h-44 sm:h-full ${isFull ? 'opacity-60 grayscale' : ''}`}>
        <RoomPicture
          name={name}
          sleeps={sleeps}
          hasView={amenities.includes('VIEW')}
          hasBalcony={amenities.includes('BALCONY')}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-5 p-5 md:flex-row md:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold break-words text-leaf">
            {name}
          </h2>
          <Link
            to={`/r/${place.slug}`}
            className="font-semibold break-words underline underline-offset-4 hover:decoration-2"
          >
            {placeText(place)}
          </Link>
          <p className="mt-2 break-words text-muted">{room.description}</p>
          <p className="mt-2">
            {room.beds}, up to {guestsText(sleeps)}
          </p>
          {amenities.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {amenities.map((amenity) => (
                <li key={amenity} className="rounded-md bg-leaf-soft px-2.5 py-1 text-sm">
                  {AMENITIES[amenity]}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="shrink-0 md:text-right">
          {isFull ? (
            <p className="text-lg font-semibold text-muted">Full on these dates</p>
          ) : (
            <>
              {roomsLeft <= 2 && (
                <p className="font-semibold text-chili">Only {roomsLeft} left</p>
              )}
              <p className="font-display text-3xl font-bold tabular-nums">
                {formatPrice(room.totalPaise)}
              </p>
              <p className="text-muted">
                {nightsText(nights)}
                {nights > 1 &&
                  `, ${nightPrice ? `${formatPrice(nightPrice)} each` : mixedPrices(room)}`}
              </p>
              <button
                type="button"
                onClick={onChoose}
                aria-label={`Choose ${name} at ${place.name}`}
                className={`${primaryButton} mt-4`}
              >
                Choose
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

type Order = 'price' | 'price-down' | 'size';
const ORDERS: Record<Order, string> = {
  price: 'Lowest price first',
  'price-down': 'Highest price first',
  size: 'Most space first',
};
const compare: Record<Order, (a: FreeRoom, b: FreeRoom) => number> = {
  price: (a, b) => a.totalPaise - b.totalPaise,
  'price-down': (a, b) => b.totalPaise - a.totalPaise,
  size: (a, b) => b.sleeps - a.sleeps,
};

interface RoomsProps {
  data: Results;
  change: Change;
  place: string;
  setPlace: (slug: string) => void;
}

function Rooms({ data, change, place, setPlace }: RoomsProps) {
  const [wants, setWants] = useState<Amenity[]>([]);
  const [order, setOrder] = useState<Order>('price');
  const [chosenId, setChosenId] = useState('');

  const places = new Map(data.rooms.map((room) => [room.place.slug, room.place]));
  const offered = (Object.keys(AMENITIES) as Amenity[]).filter((amenity) =>
    data.rooms.some(({ amenities }) => amenities.includes(amenity)),
  );
  const shown = data.rooms
    .filter(
      (room) =>
        (!place || room.place.slug === place) &&
        wants.every((amenity) => room.amenities.includes(amenity)),
    )
    // Full rooms stay visible at the end, so nobody wonders where one went.
    .sort(
      (a, b) =>
        Number(a.roomsLeft === 0) - Number(b.roomsLeft === 0) || compare[order](a, b),
    );
  const free = shown.filter(({ roomsLeft }) => roomsLeft > 0).length;
  const chosen = data.rooms.find(({ id }) => id === chosenId);
  const { checkIn, checkOut, guests } = data;

  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
      <section aria-label="Filters" className="space-y-6">
        <label className="block font-semibold">
          Place
          <select
            value={place}
            onChange={(event) => setPlace(event.target.value)}
            className={inputStyle}
          >
            <option value="">All places</option>
            {[...places].map(([slug, each]) => (
              <option key={slug} value={slug}>
                {placeText(each)}
              </option>
            ))}
          </select>
        </label>
        <label className="block font-semibold">
          Sort by
          <select
            value={order}
            onChange={(event) => setOrder(event.target.value as Order)}
            className={inputStyle}
          >
            {Object.entries(ORDERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {offered.length > 0 && (
          <fieldset>
            <legend className="font-semibold">Must have</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-x-4 lg:grid-cols-1">
              {offered.map((amenity) => (
                <label key={amenity} className="flex min-h-11 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={wants.includes(amenity)}
                    onChange={() =>
                      setWants((now) =>
                        now.includes(amenity)
                          ? now.filter((other) => other !== amenity)
                          : [...now, amenity],
                      )
                    }
                    className="size-5 shrink-0 accent-leaf"
                  />
                  {AMENITIES[amenity]}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </section>

      <section aria-label="Rooms">
        <p role="status" className="mb-4 text-lg">
          <span className="font-semibold">
            {free === 1 ? '1 kind of room is free' : `${free} kinds of room are free`}
          </span>{' '}
          from {formatDate(checkIn)} to {formatDate(checkOut)}
        </p>
        {shown.length === 0 && (
          <div className="rounded-xl border border-line bg-surface p-6 text-lg">
            <p>No room fits your search. Try fewer guests or fewer filters.</p>
            {(place || wants.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setPlace('');
                  setWants([]);
                }}
                className={`${quietButton} mt-4`}
              >
                Clear the filters
              </button>
            )}
          </div>
        )}
        <ul className="space-y-5">
          {shown.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              nights={countNights(checkIn, checkOut)}
              onChoose={() => setChosenId(room.id)}
            />
          ))}
        </ul>
      </section>
      {chosen && (
        <BookRoomDialog
          room={chosen}
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          sendsEmail={data.sendsEmail}
          change={change}
          onClose={() => setChosenId('')}
        />
      )}
    </div>
  );
}

/** Finds a free room at any place that has rooms. The search is in the address, to share it. */
export function StaysPage() {
  const [params, setParams] = useSearchParams();
  const place = params.get('place') ?? '';
  // The page filters by place itself, so choosing one needs no new search.
  const wanted = new URLSearchParams(params);
  wanted.delete('place');
  const query = wanted.toString();
  const setPlace = (slug: string) => {
    const next = new URLSearchParams(wanted);
    if (slug) next.set('place', slug);
    setParams(next, { replace: true });
  };
  const { state, retry, change } = useLoaded<Results>(
    `/stays/search${query ? `?${query}` : ''}`,
  );
  const data = state.status === 'ready' ? state.data : undefined;
  const search = data && {
    checkIn: params.get('checkIn') ?? data.checkIn,
    checkOut: params.get('checkOut') ?? data.checkOut,
    guests: Number(params.get('guests') ?? data.guests),
  };
  // The answer for other dates may still be on its way.
  const isCurrent =
    data &&
    search &&
    data.checkIn === search.checkIn &&
    data.checkOut === search.checkOut &&
    data.guests === search.guests;

  return (
    <>
      <header className="bg-leaf pb-24 text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Link to="/" className="inline-flex min-h-11 items-center py-5">
            <Brand />
          </Link>
          <h1 className="mt-6 font-display text-5xl leading-none font-extrabold tracking-tight text-balance sm:text-6xl">
            Dine downstairs. Sleep upstairs.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">
            Rooms at our restaurants, booked straight with them.
          </p>
        </div>
      </header>
      <main className="mx-auto -mt-16 max-w-6xl px-5 pb-16 sm:px-8">
        {state.status === 'loading' && (
          <div className="rounded-2xl bg-surface shadow-lg">
            <Loading />
          </div>
        )}
        {state.status === 'failed' && (
          <>
            <LoadFailed message={state.message} onRetry={retry} />
            {query && (
              <button
                type="button"
                onClick={() => setParams({})}
                className={`${quietButton} mt-4`}
              >
                Start a new search
              </button>
            )}
          </>
        )}
        {data && search && (
          <>
            <SearchBar
              data={data}
              search={search}
              onSearch={(next) =>
                setParams(
                  { ...next, guests: `${next.guests}`, ...(place && { place }) },
                  { replace: true },
                )
              }
            />
            <div className="mt-10">
              {isCurrent ? (
                <Rooms data={data} change={change} place={place} setPlace={setPlace} />
              ) : (
                <Loading />
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
