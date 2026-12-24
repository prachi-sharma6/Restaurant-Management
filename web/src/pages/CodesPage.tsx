import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { dangerButton, primaryButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';

interface Table {
  id: string;
  label: string;
  qrToken: string;
}

function Code({ table, change }: { table: Table; change: Change }) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const address = `${window.location.origin}/t/${table.qrToken}`;

  const replace = () =>
    run(async () => {
      await change(() => api(`/tables/${table.id}/new-code`, { method: 'POST' }));
      setConfirming(false);
    });

  return (
    <li className="break-inside-avoid rounded-xl border border-line bg-surface p-6 text-center">
      <h2 className="font-display text-3xl font-bold break-words text-leaf">
        {table.label}
      </h2>
      <QRCodeSVG
        value={address}
        title={`QR code for ${table.label}`}
        size={200}
        marginSize={4}
        className="mx-auto my-3 h-auto w-full max-w-52"
      />
      <p className="text-lg font-semibold">Scan to see the menu and order</p>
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
          aria-label={confirming ? undefined : `Replace the code for ${table.label}`}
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
    <Workspace<{ tables: Table[] }> path="/tables" title="QR codes">
      {({ tables }, change) => (
        <>
          <div className="mb-8 print:hidden">
            <p className="max-w-2xl text-lg">
              Print these and put one on each table. Replace a code if someone shares a
              photo of it. The old one stops working immediately.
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
              <Code key={table.id} table={table} change={change} />
            ))}
          </ul>
        </>
      )}
    </Workspace>
  );
}
