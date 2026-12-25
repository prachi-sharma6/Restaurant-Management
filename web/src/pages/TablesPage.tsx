import { useState } from 'react';
import { Link } from 'react-router';
import { EditDialog } from '../components/EditDialog';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import { TakeOrderDialog } from '../orders/TakeOrderDialog';
import type { Change } from '../lib/useLoaded';

interface Table {
  id: string;
  label: string;
  seats: number;
}

interface TableDialogProps {
  /** Leave out to add a new table. */
  table?: Table;
  change: Change;
  onClose: () => void;
}

function TableDialog({ table, change, onClose }: TableDialogProps) {
  const path = `/tables/${table?.id}`;
  const save = (form: FormData) => {
    const json = { label: form.get('label'), seats: Number(form.get('seats')) };
    return change(() =>
      table
        ? api(path, { method: 'PATCH', json })
        : api('/tables', { method: 'POST', json }),
    );
  };

  return (
    <EditDialog
      title={table ? 'Edit table' : 'New table'}
      deleteLabel="Delete table"
      onSave={save}
      onDelete={table && (() => change(() => api(path, { method: 'DELETE' })))}
      onClose={onClose}
    >
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="block font-semibold">
          Name, such as T5
          <input
            name="label"
            required
            maxLength={20}
            defaultValue={table?.label}
            className={inputStyle}
          />
        </label>
        <label className="block font-semibold">
          Seats
          <input
            name="seats"
            type="number"
            required
            min={1}
            max={50}
            defaultValue={table?.seats}
            className={inputStyle}
          />
        </label>
      </div>
    </EditDialog>
  );
}

function Tables({ tables, change }: { tables: Table[]; change: Change }) {
  const [editing, setEditing] = useState<{ table?: Table } | null>(null);
  const [ordering, setOrdering] = useState<Table | null>(null);

  return (
    <>
      {tables.length === 0 ? (
        <p className="text-lg">No tables yet. Add the first one, such as T1.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => (
            <li
              key={table.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-5"
            >
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-bold break-words text-leaf">
                  {table.label}
                </h2>
                <p className="text-lg text-muted">
                  {table.seats} {table.seats === 1 ? 'seat' : 'seats'}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOrdering(table)}
                  aria-label={`Take an order for ${table.label}`}
                  className={quietButton}
                >
                  Take an order
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ table })}
                  aria-label={`Edit ${table.label}`}
                  className={quietButton}
                >
                  Edit
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-5">
        <button type="button" onClick={() => setEditing({})} className={primaryButton}>
          Add table
        </button>
        {tables.length > 0 && (
          <Link
            to="/admin/codes"
            className="inline-flex min-h-11 items-center text-lg font-semibold text-leaf underline underline-offset-4"
          >
            Print QR codes
          </Link>
        )}
      </div>
      {ordering && (
        <TakeOrderDialog
          table={ordering}
          change={change}
          onClose={() => setOrdering(null)}
        />
      )}
      {editing && (
        <TableDialog
          table={editing.table}
          change={change}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

export function TablesPage() {
  return (
    <Workspace<{ tables: Table[] }> path="/tables" title="Tables">
      {({ tables }, change) => <Tables tables={tables} change={change} />}
    </Workspace>
  );
}
