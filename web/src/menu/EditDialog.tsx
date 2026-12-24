import { type FormEvent, type ReactNode, useState } from 'react';
import { Dialog } from '../components/Dialog';
import { dangerButton, primaryButton, quietButton } from '../components/form';

interface EditDialogProps {
  title: string;
  /** What the delete button removes. Leave out for something new. */
  deleteLabel?: string;
  onSave: (form: FormData) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}

/** A form in a dialog. It closes after saving, or stays open and says what went wrong. */
export function EditDialog({
  title,
  deleteLabel,
  onSave,
  onDelete,
  onClose,
  children,
}: EditDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
      onClose();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
      setConfirming(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => onSave(form));
  };

  return (
    <Dialog title={title} busy={busy} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-chili-soft p-4 text-chili">
            {error}
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" disabled={busy} onClick={onClose} className={quietButton}>
            Cancel
          </button>
          {onDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() => (confirming ? void run(onDelete) : setConfirming(true))}
              className={`${dangerButton} sm:ml-auto`}
            >
              {confirming ? 'Yes, delete it' : deleteLabel}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
