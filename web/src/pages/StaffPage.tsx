import { useState } from 'react';
import { type Role, ROLES } from '../auth/roles';
import { EditDialog } from '../components/EditDialog';
import { inputStyle, primaryButton, quietButton } from '../components/form';
import { Switch } from '../components/Switch';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useWorkspace';

interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
}

const MANAGED_ROLES: Role[] = ['WAITER', 'KITCHEN'];

function PasswordField({ label }: { label: string }) {
  return (
    <label className="mt-5 block font-semibold">
      {label}
      {/* Shown as text, because the admin has to pass it on to someone else. */}
      <input
        name="password"
        required
        minLength={10}
        maxLength={200}
        autoComplete="off"
        spellCheck={false}
        className={inputStyle}
      />
      <span className="mt-1.5 block font-normal text-muted">
        At least 10 characters. Give it to them in person.
      </span>
    </label>
  );
}

interface PersonDialogProps {
  /** Leave out to add someone new. */
  person?: Person;
  change: Change;
  onClose: () => void;
}

function PersonDialog({ person, change, onClose }: PersonDialogProps) {
  const save = (form: FormData) => {
    const json = Object.fromEntries(form);
    return change(() =>
      person
        ? api(`/staff/${person.id}`, { method: 'PATCH', json })
        : api('/staff', { method: 'POST', json }),
    );
  };

  return (
    <EditDialog
      title={person ? 'Edit staff' : 'New staff account'}
      onSave={save}
      onClose={onClose}
    >
      <label className="mt-6 block font-semibold">
        Name
        <input
          name="name"
          required
          maxLength={80}
          autoComplete="off"
          defaultValue={person?.name}
          className={inputStyle}
        />
      </label>
      <label className="mt-5 block font-semibold">
        Role
        <select name="role" defaultValue={person?.role} className={inputStyle}>
          {MANAGED_ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLES[role].label}
            </option>
          ))}
        </select>
      </label>
      {!person && (
        <>
          <label className="mt-5 block font-semibold">
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="off"
              className={inputStyle}
            />
          </label>
          <PasswordField label="First password" />
        </>
      )}
    </EditDialog>
  );
}

function PasswordDialog({ person, change, onClose }: Required<PersonDialogProps>) {
  return (
    <EditDialog
      title={`New password for ${person.name}`}
      onSave={(form) =>
        change(() =>
          api(`/staff/${person.id}/password`, {
            method: 'PUT',
            json: { password: form.get('password') },
          }),
        )
      }
      onClose={onClose}
    >
      <PasswordField label="New password" />
      <p className="mt-4">Saving signs them out on every device.</p>
    </EditDialog>
  );
}

interface PersonRowProps {
  person: Person;
  change: Change;
  onEdit: () => void;
  onPassword: () => void;
  onError: (message: string) => void;
}

function PersonRow({ person, change, onEdit, onPassword, onError }: PersonRowProps) {
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    onError('');
    try {
      const json = { isActive: !person.isActive };
      await change(() => api(`/staff/${person.id}`, { method: 'PATCH', json }));
    } catch (error) {
      onError(`${person.name} was not changed. ${(error as Error).message}`);
    }
    setBusy(false);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line py-4 first:border-t-0">
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="text-lg font-semibold break-words">{person.name}</h2>
        <p className="break-words text-muted">
          {ROLES[person.role].label}, {person.email}
        </p>
      </div>
      {MANAGED_ROLES.includes(person.role) && (
        <div className="flex flex-wrap items-center gap-3">
          <Switch
            label={`${person.name} can sign in`}
            on={person.isActive}
            onText="Can sign in"
            offText="Turned off"
            busy={busy}
            onChange={toggle}
            className="w-full"
          />
          <button
            type="button"
            onClick={onPassword}
            aria-label={`New password for ${person.name}`}
            className={quietButton}
          >
            New password
          </button>
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${person.name}`}
            className={quietButton}
          >
            Edit
          </button>
        </div>
      )}
    </li>
  );
}

type Editing = { what: 'person'; person?: Person } | { what: 'password'; person: Person };

function Staff({ staff, change }: { staff: Person[]; change: Change }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState('');
  const close = () => setEditing(null);

  return (
    <>
      {error && (
        <p role="alert" className="mb-6 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <ul className="rounded-xl border border-line bg-surface px-5">
        {staff.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            change={change}
            onEdit={() => setEditing({ what: 'person', person })}
            onPassword={() => setEditing({ what: 'password', person })}
            onError={setError}
          />
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setEditing({ what: 'person' })}
        className={`${primaryButton} mt-8`}
      >
        Add staff
      </button>
      {editing?.what === 'person' && (
        <PersonDialog person={editing.person} change={change} onClose={close} />
      )}
      {editing?.what === 'password' && (
        <PasswordDialog person={editing.person} change={change} onClose={close} />
      )}
    </>
  );
}

export function StaffPage() {
  return (
    <Workspace<{ staff: Person[] }> path="/staff" title="Staff">
      {({ staff }, change) => <Staff staff={staff} change={change} />}
    </Workspace>
  );
}
