import { useState } from 'react';
import { EditDialog } from '../components/EditDialog';
import { dangerButton, inputStyle, primaryButton, quietButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { formatPrice, priceToText, textToPaise } from '../menu/menu';
import { useAction } from '../orders/useAction';
import type { RoomType, Stay } from '../rooms/hotel';
import { RoomCalendar } from '../rooms/RoomCalendar';
import { AMENITIES, formatDate, guestsText } from '../rooms/rooms';

interface TypeDialogProps {
  /** Leave out to add a new room type. */
  type?: RoomType;
  change: Change;
  onClose: () => void;
}

function TypeDialog({ type, change, onClose }: TypeDialogProps) {
  const path = `/hotel/types/${type?.id}`;
  const save = (form: FormData) => {
    const pricePaise = textToPaise(String(form.get('price')));
    if (!pricePaise) throw new Error('Enter a price for one night, such as 3200.');
    const weekend = String(form.get('weekendPrice')).trim();
    const weekendPricePaise = weekend ? textToPaise(weekend) : null;
    if (weekend && !weekendPricePaise) {
      throw new Error('Enter a weekend price, such as 3800, or leave it empty.');
    }
    const json = {
      name: form.get('name'),
      description: form.get('description'),
      beds: form.get('beds'),
      sleeps: Number(form.get('sleeps')),
      amenities: form.getAll('amenities'),
      pricePaise,
      weekendPricePaise,
    };
    return change(() =>
      type
        ? api(path, { method: 'PATCH', json })
        : api('/hotel/types', { method: 'POST', json }),
    );
  };

  return (
    <EditDialog
      title={type ? 'Edit room type' : 'New room type'}
      deleteLabel="Delete room type"
      onSave={async (form) => save(form)}
      onDelete={type && (() => change(() => api(path, { method: 'DELETE' })))}
      onClose={onClose}
    >
      <label className="mt-6 block font-semibold">
        Name, such as Garden Double
        <input
          name="name"
          required
          maxLength={60}
          defaultValue={type?.name}
          className={inputStyle}
        />
      </label>
      <label className="mt-5 block font-semibold">
        Description (optional)
        <textarea
          name="description"
          rows={2}
          maxLength={300}
          defaultValue={type?.description}
          className={`${inputStyle} py-3`}
        />
      </label>
      <label className="mt-5 block font-semibold">
        Beds, such as 1 king bed
        <input
          name="beds"
          required
          maxLength={60}
          defaultValue={type?.beds}
          className={inputStyle}
        />
      </label>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className="block font-semibold">
          Price per night in ₹
          <input
            name="price"
            required
            inputMode="decimal"
            autoComplete="off"
            defaultValue={type && priceToText(type.pricePaise)}
            className={inputStyle}
          />
        </label>
        <label className="block font-semibold">
          Friday and Saturday (optional)
          <input
            name="weekendPrice"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={
              type?.weekendPricePaise ? priceToText(type.weekendPricePaise) : ''
            }
            className={inputStyle}
          />
        </label>
        <label className="block font-semibold">
          Most guests
          <input
            name="sleeps"
            type="number"
            required
            min={1}
            max={10}
            defaultValue={type?.sleeps ?? 2}
            className={inputStyle}
          />
        </label>
      </div>
      <fieldset className="mt-5">
        <legend className="font-semibold">What it has</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-x-4">
          {Object.entries(AMENITIES).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2.5">
              <input
                type="checkbox"
                name="amenities"
                value={value}
                defaultChecked={type?.amenities.some((amenity) => amenity === value)}
                className="size-5 shrink-0 accent-leaf"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </EditDialog>
  );
}

function RoomDialog({ type, change, onClose }: Required<TypeDialogProps>) {
  return (
    <EditDialog
      title={`New ${type.name}`}
      onSave={(form) =>
        change(() =>
          api(`/hotel/types/${type.id}/rooms`, {
            method: 'POST',
            json: { label: form.get('label') },
          }),
        )
      }
      onClose={onClose}
    >
      <label className="mt-6 block font-semibold">
        Room number
        <input
          name="label"
          required
          maxLength={20}
          autoComplete="off"
          className={inputStyle}
        />
      </label>
    </EditDialog>
  );
}

interface TypeCardProps {
  type: RoomType;
  change: Change;
  onEdit: () => void;
  onAddRoom: () => void;
}

function TypeCard({ type, change, onEdit, onAddRoom }: TypeCardProps) {
  const { busy, error, run } = useAction();
  const [removing, setRemoving] = useState('');

  const remove = (id: string) =>
    run(async () => {
      await change(() => api(`/hotel/rooms/${id}`, { method: 'DELETE' })).finally(() =>
        setRemoving(''),
      );
    });

  return (
    <li className="rounded-xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-display text-2xl font-bold break-words text-leaf">
            {type.name}
          </h3>
          <p className="text-lg text-muted">
            {formatPrice(type.pricePaise)} a night, up to {guestsText(type.sleeps)}
          </p>
          {type.weekendPricePaise && (
            <p className="text-lg text-muted">
              {formatPrice(type.weekendPricePaise)} on Friday and Saturday
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${type.name}`}
          className={quietButton}
        >
          Edit
        </button>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {type.rooms.map(({ id, label }) => (
          <li key={id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => (removing === id ? remove(id) : setRemoving(id))}
              aria-label={
                removing === id ? `Yes, delete room ${label}` : `Delete room ${label}`
              }
              className={`min-h-11 rounded-lg px-3.5 font-bold ${removing === id ? 'bg-chili text-white' : 'bg-leaf-soft hover:bg-chili-soft'}`}
            >
              {removing === id ? `Delete ${label}?` : label}
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={onAddRoom}
            aria-label={`Add room to ${type.name}`}
            className={quietButton}
          >
            Add room
          </button>
        </li>
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-chili">
          {error}
        </p>
      )}
    </li>
  );
}

function StayRow({ stay, change }: { stay: Stay; change: Change }) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const cancel = () =>
    run(() => change(() => api(`/hotel/stays/${stay.id}/cancel`, { method: 'POST' })));

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <p className="w-16 font-display text-2xl font-bold break-words text-leaf">
          {stay.roomLabel}
        </p>
        <p className="min-w-0 flex-1 basis-60 text-lg">
          <span className="block font-semibold break-words">{stay.guestName}</span>
          <span className="text-muted">
            {formatDate(stay.checkIn)} to {formatDate(stay.checkOut)},{' '}
            {guestsText(stay.guests)}
          </span>
        </p>
        <p className="text-lg font-semibold tabular-nums">
          {formatPrice(stay.totalPaise)}
        </p>
        <a
          href={`tel:${stay.phone.replace(/[ -]/g, '')}`}
          className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4"
        >
          {stay.phone}
        </a>
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirming ? cancel() : setConfirming(true))}
          aria-label={confirming ? undefined : `Cancel stay of ${stay.guestName}`}
          className={dangerButton}
        >
          {confirming ? 'Yes, cancel and free the room' : 'Cancel stay'}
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

interface HotelData {
  today: string;
  types: RoomType[];
  stays: Stay[];
}
type Editing = { what: 'type'; type?: RoomType } | { what: 'room'; type: RoomType };

function Hotel({ data, change }: { data: HotelData; change: Change }) {
  const { today, types, stays } = data;
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);
  const rooms = types.reduce((sum, type) => sum + type.rooms.length, 0);

  const arriving = stays.filter(({ checkIn }) => checkIn === today);
  const leaving = stays.filter(({ checkOut }) => checkOut === today);
  const tonight = stays.filter(
    ({ checkIn, checkOut }) => checkIn <= today && today < checkOut,
  );
  const figures = [
    ['Free tonight', `${rooms - tonight.length} of ${rooms}`],
    ['Arriving today', arriving.length],
    ['Leaving today', leaving.length],
  ];

  return (
    <div className="space-y-12">
      {rooms > 0 && (
        <>
          <dl className="flex flex-wrap gap-x-14 gap-y-6">
            {figures.map(([label, value]) => (
              <div key={label}>
                <dt className="text-lg text-muted">{label}</dt>
                <dd className="font-display text-4xl font-bold text-leaf tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <RoomCalendar today={today} types={types} stays={stays} />
        </>
      )}

      <section aria-labelledby="stays-title">
        <h2 id="stays-title" className="font-display text-2xl font-bold">
          Bookings
        </h2>
        <p className="mt-2 text-lg">
          Guests book at{' '}
          <a
            href="/stays"
            target="_blank"
            rel="noreferrer"
            className="font-semibold break-all text-leaf underline underline-offset-4"
          >
            {window.location.origin}/stays
          </a>
          .
        </p>
        {stays.length === 0 ? (
          <p className="mt-3 text-lg text-muted">Nobody has booked yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface px-5">
            {stays.map((stay) => (
              <StayRow key={stay.id} stay={stay} change={change} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="types-title">
        <h2 id="types-title" className="font-display text-2xl font-bold">
          Room types
        </h2>
        {rooms > 0 && (
          <p className="mt-2 text-lg">Tap a room number to delete that room.</p>
        )}
        {types.length === 0 ? (
          <p className="mt-3 text-lg">
            Add a room type first, such as Garden Double, then its room numbers.
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {types.map((type) => (
              <TypeCard
                key={type.id}
                type={type}
                change={change}
                onEdit={() => setEditing({ what: 'type', type })}
                onAddRoom={() => setEditing({ what: 'room', type })}
              />
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => setEditing({ what: 'type' })}
          className={`${primaryButton} mt-6`}
        >
          Add room type
        </button>
      </section>
      {editing?.what === 'type' && (
        <TypeDialog type={editing.type} change={change} onClose={close} />
      )}
      {editing?.what === 'room' && (
        <RoomDialog type={editing.type} change={change} onClose={close} />
      )}
    </div>
  );
}

export function RoomsPage() {
  return (
    <Workspace<HotelData> path="/hotel" live="/live" title="Rooms">
      {(data, change) => <Hotel data={data} change={change} />}
    </Workspace>
  );
}
