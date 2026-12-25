import { type FormEvent, useState } from 'react';
import { inputStyle, quietButton } from '../components/form';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';

interface DiscountFormProps {
  bill: { id: string; discountPercent: number; discountReason: string };
  /** The most this person may take off. The API checks it again. */
  limit: number;
  change: Change;
  onSaved?: () => void;
}

export function DiscountForm({ bill, limit, change, onSaved }: DiscountFormProps) {
  const { busy, error, run } = useAction();
  const [percent, setPercent] = useState(String(bill.discountPercent || ''));
  const [reason, setReason] = useState(bill.discountReason);

  const save = (json: { percent: number; reason: string }) =>
    run(async () => {
      await change(() => api(`/bills/${bill.id}/discount`, { method: 'PUT', json }));
      onSaved?.();
    });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save({ percent: Number(percent), reason });
  };

  return (
    <form onSubmit={submit} className="mt-4">
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <label className="block font-semibold">
          Discount in %
          <input
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={limit}
            step={1}
            value={percent}
            onChange={(event) => setPercent(event.target.value)}
            className={inputStyle}
          />
        </label>
        <label className="block font-semibold">
          Reason
          <input
            required
            maxLength={100}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={inputStyle}
          />
        </label>
      </div>
      {limit < 100 && (
        <p className="mt-2 text-muted">
          You can take off up to {limit}%. An admin can give more.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-chili">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={quietButton}>
          Apply discount
        </button>
        {bill.discountPercent > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void save({ percent: 0, reason: '' })}
            className={quietButton}
          >
            Remove discount
          </button>
        )}
      </div>
    </form>
  );
}
