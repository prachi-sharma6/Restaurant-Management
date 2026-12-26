import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { dangerButton, primaryButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';

interface Place {
  id: string;
  label: string;
  qrToken: string;
}

interface CodeProps {
  place: Place;
  isRoom?: boolean;
  change: Change;
}

function Code({ place, isRoom = false, change }: CodeProps) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const address = `${window.location.origin}/${isRoom ? 'room' : 't'}/${place.qrToken}`;
  const name = isRoom ? `Room ${place.label}` : place.label;

  const replace = () =>
    run(async () => {
      await change(() =>
        api(`${isRoom ? '/hotel/rooms' : '/tables'}/${place.id}/new-code`, {
          method: 'POST',
        }),
      );
      setConfirming(false);
    });

  return (
    <li className="break-inside-avoid rounded-xl border border-line bg-surface p-6 text-center">
      <h2 className="font-display text-3xl font-bold break-words text-leaf">{name}</h2>
      <QRCodeSVG
        value={address}
        title={`QR code for ${name}`}
        size={200}
        marginSize={4}
        className="mx-auto my-3 h-auto w-full max-w-52"
      />
      <p className="text-lg font-semibold">
        {isRoom ? 'Scan to order to your room' : 'Scan to see the menu and order'}
      </p>
      <div className="mt-3 print:hidden">
        <a
          href={address}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center px-4 font-semibold text-leaf underline underline-offset-4"
        >
          Open as a guest
        </a>
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirming ? replace() : setConfirming(true))}
          aria-label={confirming ? undefined : `Replace code for ${name}`}
          className={dangerButton}
        >
          {confirming ? 'Yes, end the old code' : 'Replace code'}
        </button>
        {error && (
          <p role="alert" className="mt-2 text-chili">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}

export function CodesPage() {
  return (
    <Workspace<{ tables: Place[]; rooms: Place[] }> path="/tables/codes" title="QR codes">
      {({ tables, rooms }, change) => (
        <>
          <div className="mb-8 print:hidden">
            <p className="max-w-2xl text-lg">
              Print these and put one on each table and in each hotel room. Replace a code
              if someone shares a photo of it. The old one stops working immediately.
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className={`${primaryButton} mt-5`}
            >
              Print all
            </button>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
            {tables.map((table) => (
              <Code key={table.id} place={table} change={change} />
            ))}
            {rooms.map((room) => (
              <Code key={room.id} place={room} isRoom change={change} />
            ))}
          </ul>
        </>
      )}
    </Workspace>
  );
}
