import { useEffect, useState } from 'react';
import { primaryButton } from '../components/form';
import { api, type ApiError } from '../lib/api';
import { goTo } from '../lib/goTo';
import type { Change } from '../lib/useLoaded';
import { formatPrice } from '../menu/menu';
import { useAction } from '../orders/useAction';

const CHECK_AGAIN_MS = 5_000;

/** Opens the payment service's own page, so card details never reach this app. */
export function PayOnline({ token, leftPaise }: { token: string; leftPaise: number }) {
  const { busy, error, run } = useAction();
  const pay = () =>
    run(async () => {
      const path = `/guest/${token}/pay`;
      goTo((await api<{ url: string }>(path, { method: 'POST' })).url);
    });
  return (
    <div className="mt-4">
      <button type="button" disabled={busy} onClick={pay} className={primaryButton}>
        {busy ? 'Opening…' : `Pay ${formatPrice(leftPaise)} online`}
      </button>
      <p className="mt-2 text-muted">This is a test payment. No real money moves.</p>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
    </div>
  );
}

interface Result {
  status: 'PENDING' | 'PAID' | 'CLOSED';
  amountPaise: number;
}

/** After coming back from the payment page. The API asks the service what really happened. */
export function PaymentResult({
  token,
  id,
  change,
}: {
  token: string;
  id: string;
  change: Change;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [checks, setChecks] = useState(0);
  const [isUnknown, setIsUnknown] = useState(false);
  const isOver = isUnknown || (result !== null && result.status !== 'PENDING');

  useEffect(() => {
    if (isOver) return;
    let isGone = false;
    const check = async () => {
      const path = `/guest/${token}/payments/${encodeURIComponent(id)}/check`;
      let latest: Result | undefined;
      try {
        await change(async () => {
          latest = await api<Result>(path, { method: 'POST' });
        });
      } catch (error) {
        // Without an answer nothing is certain yet, so ask again. An old address is different.
        if (!isGone && (error as ApiError).status === 404) setIsUnknown(true);
      }
      if (isGone) return;
      if (latest) setResult(latest);
      setChecks((count) => count + 1);
    };
    const timer = setTimeout(() => void check(), checks === 0 ? 0 : CHECK_AGAIN_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [token, id, change, checks, isOver]);

  if (isUnknown) return null;
  const paid = result?.status === 'PAID';
  return (
    <p
      role="status"
      className={`mb-6 rounded-lg p-4 text-lg font-semibold ${paid ? 'bg-leaf-soft text-leaf' : 'bg-saffron-soft'}`}
    >
      {paid
        ? `We have your payment of ${formatPrice(result.amountPaise)}. Thank you!`
        : result?.status === 'CLOSED'
          ? 'This payment did not go through. You can try again.'
          : 'Checking your payment…'}
    </p>
  );
}
