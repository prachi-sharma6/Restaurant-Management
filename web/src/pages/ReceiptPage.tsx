import { Link, useParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { ROLES } from '../auth/roles';
import { type BillAmounts, type PaymentMethod, PAYMENTS } from '../billing/billing';
import { BillLines } from '../billing/BillLines';
import { LoadFailed, Loading } from '../components/Feedback';
import { primaryButton } from '../components/form';
import { useLoaded } from '../lib/useLoaded';
import { formatPrice } from '../menu/menu';

interface Receipt extends BillAmounts {
  number: string;
  tableLabel: string;
  closedAt: string;
  paymentMethod: PaymentMethod | null;
  sellerName: string;
  sellerAddress: string;
  sellerGstin: string;
  closedBy: string;
  items: { name: string; pricePaise: number; quantity: number }[];
}

/** The government's code for food served in a restaurant. */
const SERVICE_CODE = '996331';

const dateAndTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
  timeStyle: 'short',
});

function Paper({ receipt }: { receipt: Receipt }) {
  const { items, gstPercent, paymentMethod } = receipt;
  return (
    <article className="bg-surface p-6 print:bg-white print:p-0 print:text-black">
      <header className="text-center">
        <h1 className="font-display text-3xl font-bold break-words">
          {receipt.sellerName}
        </h1>
        {receipt.sellerAddress && <p className="break-words">{receipt.sellerAddress}</p>}
        {receipt.sellerGstin && <p>GSTIN {receipt.sellerGstin}</p>}
        <p className="mt-3 text-lg font-bold">
          {gstPercent > 0 ? 'Tax invoice' : 'Bill'}
        </p>
      </header>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 border-y border-dashed border-ink py-3">
        {receipt.number && (
          <>
            <dt>Number</dt>
            <dd className="text-right font-semibold">{receipt.number}</dd>
          </>
        )}
        <dt>Date</dt>
        <dd className="text-right">{dateAndTime.format(new Date(receipt.closedAt))}</dd>
        <dt>Served at</dt>
        <dd className="text-right break-words">{receipt.tableLabel}</dd>
      </dl>
      <table className="my-3 w-full text-left">
        <thead>
          <tr>
            <th className="pb-1">Item</th>
            <th className="pb-1 pl-3 text-right">Qty</th>
            <th className="pb-1 pl-3 text-right">Price</th>
            <th className="pb-1 pl-3 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="align-top tabular-nums">
          {items.map(({ name, pricePaise, quantity }) => (
            <tr key={`${name} ${pricePaise}`}>
              <td className="py-0.5 break-words">{name}</td>
              <td className="py-0.5 pl-3 text-right">{quantity}</td>
              <td className="py-0.5 pl-3 text-right">{formatPrice(pricePaise)}</td>
              <td className="py-0.5 pl-3 text-right">
                {formatPrice(pricePaise * quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-dashed border-ink pt-3">
        <BillLines bill={receipt} />
      </div>
      <footer className="mt-4 text-center">
        {paymentMethod && <p>Paid by {PAYMENTS[paymentMethod]}</p>}
        {receipt.closedBy && <p>Payment taken by {receipt.closedBy}</p>}
        {gstPercent > 0 && <p>SAC {SERVICE_CODE}, restaurant service</p>}
        <p className="mt-3 font-semibold">Thank you. Please visit again.</p>
      </footer>
    </article>
  );
}

/** A paid bill as wide as a roll in a receipt printer. It also prints on normal paper. */
export function ReceiptPage() {
  const { id = '' } = useParams();
  const { user, endSession } = useAuth();
  const { state, retry } = useLoaded<Receipt>(`/bills/${encodeURIComponent(id)}`, {
    onSignedOut: endSession,
  });

  return (
    <main className="mx-auto max-w-sm px-4 py-8 print:m-0 print:w-[72mm] print:max-w-none print:p-0 print:text-sm">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to={
            user?.role === 'RESTAURANT_ADMIN' ? '/admin/billing' : ROLES[user!.role].home
          }
          className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4"
        >
          Back
        </Link>
        {state.status === 'ready' && (
          <button type="button" onClick={() => window.print()} className={primaryButton}>
            Print receipt
          </button>
        )}
      </div>
      {state.status === 'loading' && <Loading />}
      {state.status === 'failed' && (
        <LoadFailed message={state.message} onRetry={retry} />
      )}
      {state.status === 'ready' && (
        <>
          <Paper receipt={state.data} />
          <div aria-hidden className="ticket-edge print:hidden" />
        </>
      )}
    </main>
  );
}
