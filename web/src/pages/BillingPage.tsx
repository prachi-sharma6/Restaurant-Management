import { useState } from 'react';
import { Link } from 'react-router';
import {
  type BillAmounts,
  type BillingSettings,
  type PaymentMethod,
  PAYMENTS,
} from '../billing/billing';
import { BillLines } from '../billing/BillLines';
import { DiscountForm } from '../billing/DiscountForm';
import { SettingsDialog } from '../billing/SettingsDialog';
import { Dialog } from '../components/Dialog';
import { inputStyle, quietButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import type { Change } from '../lib/useLoaded';
import { formatPrice } from '../menu/menu';
import { formatTime } from '../reservations/format';
import { formatDate } from '../rooms/rooms';

interface OpenBill extends BillAmounts {
  id: string;
  tableLabel: string;
  discountReason: string;
}
interface BillingData {
  date: string;
  today: string;
  settings: BillingSettings;
  open: OpenBill[];
  paid: {
    id: string;
    number: string;
    tableLabel: string;
    closedAt: string;
    paymentMethod: PaymentMethod | null;
    totalPaise: number;
    discountPercent: number;
  }[];
}

function OpenBills({ bills, change }: { bills: OpenBill[]; change: Change }) {
  const [changingId, setChangingId] = useState('');
  const changing = bills.find(({ id }) => id === changingId);
  const close = () => setChangingId('');

  if (bills.length === 0) {
    return <p className="mt-3 text-lg text-muted">No table has an open bill.</p>;
  }
  return (
    <>
      <ul className="mt-4 rounded-xl border border-line bg-surface px-5">
        {bills.map((bill) => (
          <li
            key={bill.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-4 text-lg first:border-t-0"
          >
            <span className="min-w-0 flex-1 basis-40 font-semibold break-words">
              {bill.tableLabel}
              {bill.discountPercent > 0 && (
                <span className="block font-normal text-muted">
                  {bill.discountPercent}% off: {bill.discountReason}
                </span>
              )}
            </span>
            <span className="font-semibold tabular-nums">
              {formatPrice(bill.totalPaise)}
            </span>
            <button
              type="button"
              onClick={() => setChangingId(bill.id)}
              aria-label={`Discount for ${bill.tableLabel}`}
              className={quietButton}
            >
              Discount
            </button>
          </li>
        ))}
      </ul>
      {changing && (
        <Dialog
          title={`Discount for ${changing.tableLabel}`}
          busy={false}
          onClose={close}
        >
          <div className="mt-5">
            <BillLines bill={changing} />
          </div>
          <DiscountForm bill={changing} limit={100} change={change} onSaved={close} />
          <button type="button" onClick={close} className={`${quietButton} mt-6`}>
            Close
          </button>
        </Dialog>
      )}
    </>
  );
}

/** Open bills, receipts of any day, and what is printed on them. */
export function BillingPage() {
  const [date, setDate] = useState('');
  const [editing, setEditing] = useState(false);
  const path = date ? `/billing?date=${date}` : '/billing';

  return (
    <Workspace<BillingData> path={path} live="/live" title="Billing">
      {({ settings, open, paid, today, date: shown }, change) => (
        <div className="grid gap-12">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-leaf-soft p-5">
            <p className="text-lg">
              {settings.gstPercent > 0
                ? `${settings.gstPercent}% GST is added to every bill. GSTIN ${settings.gstin}.`
                : 'Your bills have no GST. Add your GSTIN to charge it.'}
            </p>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={`${quietButton} bg-surface`}
            >
              GST and bill settings
            </button>
          </div>

          <section aria-labelledby="open-title">
            <h2 id="open-title" className="font-display text-2xl font-bold">
              Open bills
            </h2>
            <OpenBills bills={open} change={change} />
          </section>

          <section aria-labelledby="paid-title">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="paid-title" className="font-display text-2xl font-bold">
                Paid {shown === today ? 'today' : `on ${formatDate(shown)}`}
              </h2>
              <label className="font-semibold">
                Date
                <input
                  type="date"
                  value={date || shown}
                  max={today}
                  onChange={(event) => setDate(event.target.value)}
                  className={inputStyle}
                />
              </label>
            </div>
            {paid.length === 0 ? (
              <p className="mt-3 text-lg text-muted">
                No bills were paid on this day. Choose another date to see older ones.
              </p>
            ) : (
              <ul className="mt-4 rounded-xl border border-line bg-surface px-5 text-lg">
                {paid.map((bill) => (
                  <li
                    key={bill.id}
                    className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-line py-3 first:border-t-0"
                  >
                    <span className="min-w-0 flex-1 basis-48 break-words">
                      <span className="font-semibold">{bill.number || 'No number'}</span>
                      <span className="block text-muted">
                        {bill.tableLabel}, {formatTime(bill.closedAt)}
                        {bill.paymentMethod && `, ${PAYMENTS[bill.paymentMethod]}`}
                        {bill.discountPercent > 0 && `, ${bill.discountPercent}% off`}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatPrice(bill.totalPaise)}
                    </span>
                    <Link
                      to={`/receipt/${bill.id}`}
                      aria-label={`Receipt ${bill.number}`}
                      className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4"
                    >
                      Receipt
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {editing && (
            <SettingsDialog
              settings={settings}
              change={change}
              onClose={() => setEditing(false)}
            />
          )}
        </div>
      )}
    </Workspace>
  );
}
