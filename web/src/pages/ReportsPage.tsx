import { useState } from 'react';
import {
  type BillAmounts,
  billsText,
  type PaymentMethod,
  PAYMENTS,
  todayInIndia,
} from '../billing/billing';
import { type DaySales, SalesChart } from '../billing/SalesChart';
import { inputStyle } from '../components/form';
import { Workspace } from '../components/Workspace';
import { formatPrice } from '../menu/menu';
import { addDays, formatDate } from '../rooms/rooms';

interface Report {
  from: string;
  to: string;
  totals: Omit<BillAmounts, 'discountPercent' | 'gstPercent'> & { bills: number };
  days: DaySales[];
  payments: { method: PaymentMethod; bills: number; totalPaise: number }[];
  dishes: { name: string; quantity: number; salesPaise: number }[];
}
interface Range {
  from: string;
  to: string;
}

const MAX_DAYS = 366;

/** The ranges managers ask for most, ending today. */
export function presetsFor(today: string): Record<string, Range> {
  const thisMonth = `${today.slice(0, 7)}-01`;
  const endOfLast = addDays(thisMonth, -1);
  return {
    Today: { from: today, to: today },
    'Last 7 days': { from: addDays(today, -6), to: today },
    'Last 30 days': { from: addDays(today, -29), to: today },
    'This month': { from: thisMonth, to: today },
    'Last month': { from: `${endOfLast.slice(0, 7)}-01`, to: endOfLast },
  };
}

/** Moves the other end along when a chosen day would leave an impossible range. */
export function withEnd(range: Range, end: 'from' | 'to', date: string): Range {
  if (end === 'from') {
    const last = addDays(date, MAX_DAYS - 1);
    const to = range.to < date ? date : range.to > last ? last : range.to;
    return { from: date, to };
  }
  const first = addDays(date, 1 - MAX_DAYS);
  const from = range.from > date ? date : range.from < first ? first : range.from;
  return { from, to: date };
}

function Money({ label, paise }: { label: string; paise: number }) {
  return (
    <div className="flex justify-between gap-4 border-t border-line py-2.5 first:border-t-0">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">
        {paise < 0 ? `−${formatPrice(-paise)}` : formatPrice(paise)}
      </dd>
    </div>
  );
}

function BestSellers({ dishes }: { dishes: Report['dishes'] }) {
  const most = dishes[0]?.quantity ?? 1;
  return (
    <table className="mt-3 w-full text-left text-lg">
      <thead className="text-base text-muted">
        <tr>
          <th className="py-1 font-semibold">Dish</th>
          <th className="py-1 pl-4 text-right font-semibold">Sold</th>
          <th className="py-1 pl-4 text-right font-semibold">Sales</th>
        </tr>
      </thead>
      <tbody>
        {dishes.map(({ name, quantity, salesPaise }) => (
          <tr key={name} className="border-t border-line align-top">
            <td className="w-full py-2.5">
              <span className="break-words">{name}</span>
              <span
                aria-hidden
                className="mt-1.5 block h-2 rounded-r bg-chart"
                style={{ width: `${(quantity / most) * 100}%` }}
              />
            </td>
            <td className="py-2.5 pl-4 text-right font-semibold tabular-nums">
              {quantity}
            </td>
            <td className="py-2.5 pl-4 text-right tabular-nums">
              {formatPrice(salesPaise)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Figures({ report }: { report: Report }) {
  const { totals, days, payments, dishes, from, to } = report;
  const { bills, totalPaise, subtotalPaise, discountPaise } = totals;
  if (bills === 0) {
    return <p className="mt-10 text-lg">No bills were paid in this time.</p>;
  }
  const figures = {
    Sales: formatPrice(totalPaise),
    Bills: bills.toLocaleString('en-IN'),
    'Average bill': formatPrice(Math.round(totalPaise / bills / 100) * 100),
  };
  return (
    <>
      <dl className="mt-10 flex flex-wrap gap-x-14 gap-y-6">
        {Object.entries(figures).map(([label, value]) => (
          <div key={label}>
            <dt className="text-lg text-muted">{label}</dt>
            <dd className="text-4xl font-bold break-words text-leaf sm:text-5xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {from !== to && (
        <section aria-labelledby="days-title" className="mt-12">
          <h2 id="days-title" className="mb-6 font-display text-2xl font-bold">
            Sales, with GST
          </h2>
          <SalesChart key={`${from} ${to}`} days={days} from={from} to={to} />
        </section>
      )}
      <div className="mt-12 grid gap-12 lg:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="dishes-title">
          <h2 id="dishes-title" className="font-display text-2xl font-bold">
            Best sellers
          </h2>
          <BestSellers dishes={dishes} />
          <p className="mt-3 text-muted">Dish sales are before discounts and GST.</p>
        </section>
        <div className="grid content-start gap-12">
          <section aria-labelledby="gst-title">
            <h2 id="gst-title" className="font-display text-2xl font-bold">
              GST summary
            </h2>
            <dl className="mt-3 text-lg">
              <Money label="Dishes" paise={subtotalPaise} />
              <Money label="Discounts" paise={-discountPaise} />
              <Money label="Taxable value" paise={subtotalPaise - discountPaise} />
              <Money label="CGST" paise={totals.cgstPaise} />
              <Money label="SGST" paise={totals.sgstPaise} />
              <Money label="Round off" paise={totals.roundOffPaise} />
              <Money label="Total" paise={totalPaise} />
            </dl>
          </section>
          <section aria-labelledby="payments-title">
            <h2 id="payments-title" className="font-display text-2xl font-bold">
              How guests paid
            </h2>
            <dl className="mt-3 text-lg">
              {payments.map(({ method, ...payment }) => (
                <Money
                  key={method}
                  label={`${PAYMENTS[method]}, ${billsText(payment.bills)}`}
                  paise={payment.totalPaise}
                />
              ))}
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}

export function ReportsPage() {
  const today = todayInIndia();
  const presets = presetsFor(today);
  const [range, setRange] = useState<Range>(presets['Last 30 days']!);
  const query = `from=${range.from}&to=${range.to}`;

  return (
    <Workspace<Report> path={`/reports/sales?${query}`} title="Reports">
      {(report) => {
        const isLoading = report.from !== range.from || report.to !== range.to;
        return (
          <>
            <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
              <div role="group" aria-label="Time" className="flex flex-wrap gap-2">
                {Object.entries(presets).map(([label, preset]) => {
                  const isChosen = preset.from === range.from && preset.to === range.to;
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={isChosen}
                      onClick={() => setRange(preset)}
                      className="min-h-11 rounded-lg border border-muted/60 px-4 font-semibold hover:bg-leaf-soft aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-white"
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-4">
                {(['from', 'to'] as const).map((end) => (
                  <label key={end} className="font-semibold">
                    {end === 'from' ? 'From' : 'To'}
                    <input
                      type="date"
                      value={range[end]}
                      max={today}
                      onChange={({ target }) =>
                        target.value && setRange(withEnd(range, end, target.value))
                      }
                      className={inputStyle}
                    />
                  </label>
                ))}
              </div>
            </div>
            <div aria-busy={isLoading} className={isLoading ? 'opacity-50' : ''}>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <p role="status" className="text-lg">
                  {report.from === report.to
                    ? formatDate(report.from)
                    : `${formatDate(report.from)} to ${formatDate(report.to)}`}
                </p>
                {report.totals.bills > 0 && (
                  <a
                    href={`/api/reports/bills.csv?from=${report.from}&to=${report.to}`}
                    download
                    className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4"
                  >
                    Download the bills for Excel
                  </a>
                )}
              </div>
              <Figures report={report} />
            </div>
          </>
        );
      }}
    </Workspace>
  );
}
