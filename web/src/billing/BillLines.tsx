import type { ReactNode } from 'react';
import { formatPrice } from '../menu/menu';
import type { BillAmounts } from './billing';

function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-0.5">
      <dt>{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

/** From the price of the dishes to what the guests pay. Leaves out lines that change nothing. */
export function BillLines({ bill }: { bill: BillAmounts }) {
  const { subtotalPaise, discountPercent, discountPaise, gstPercent, totalPaise } = bill;
  const hasSteps = discountPaise > 0 || gstPercent > 0 || !!bill.roundOffPaise;
  return (
    <dl className="text-lg print:text-sm">
      {hasSteps && <Line label="Subtotal">{formatPrice(subtotalPaise)}</Line>}
      {discountPaise > 0 && (
        <Line label={`Discount ${discountPercent}%`}>−{formatPrice(discountPaise)}</Line>
      )}
      {gstPercent > 0 && (
        <>
          <Line label={`CGST ${gstPercent / 2}%`}>{formatPrice(bill.cgstPaise)}</Line>
          <Line label={`SGST ${gstPercent / 2}%`}>{formatPrice(bill.sgstPaise)}</Line>
        </>
      )}
      {!!bill.roundOffPaise && (
        <Line label="Round off">
          {bill.roundOffPaise < 0 ? '−' : '+'}
          {formatPrice(Math.abs(bill.roundOffPaise))}
        </Line>
      )}
      <div className="mt-2 flex justify-between gap-4 border-t-2 border-ink pt-2 text-2xl font-bold print:text-xl">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatPrice(totalPaise)}</dd>
      </div>
    </dl>
  );
}
