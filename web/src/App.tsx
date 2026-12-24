import { type ServiceStatus, useHealth } from './lib/useHealth';

const STATUS: Record<ServiceStatus, { label: string; style: string }> = {
  checking: { label: 'Checking', style: 'bg-saffron-soft text-ink' },
  connected: { label: 'Connected', style: 'bg-leaf-soft text-leaf' },
  offline: { label: 'Offline', style: 'bg-chili-soft text-chili' },
  unknown: { label: 'Unknown', style: 'bg-line/50 text-muted' },
};

function StatusRow({ name, status }: { name: string; status: ServiceStatus }) {
  const { label, style } = STATUS[status];
  return (
    <div className="flex items-center justify-between gap-4 border-t border-dashed border-line py-4">
      <dt className="text-lg font-medium">{name}</dt>
      <dd className={`rounded-md px-3 py-1 font-semibold ${style}`}>{label}</dd>
    </div>
  );
}

export function App() {
  const { health, checkAgain } = useHealth();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3 px-5 py-6 sm:px-8">
        <img src="/favicon.svg" alt="" className="size-9" />
        <span className="font-display text-2xl font-bold text-leaf">DineFlow</span>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-12 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
        <div>
          <h1 className="font-display text-5xl leading-[1.02] font-bold tracking-tight text-balance text-leaf sm:text-6xl lg:text-7xl">
            From the table to the kitchen, without the wait.
          </h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted">
            DineFlow is being built to keep a restaurant’s guests, kitchen and waiters on
            the same order.
          </p>
        </div>

        <section aria-labelledby="status-title" className="drop-shadow-lg">
          <div className="rounded-t-xl border-t-8 border-saffron bg-surface px-6 pt-6 pb-5 sm:px-8">
            <h2 id="status-title" className="font-display text-2xl font-bold">
              System check
            </h2>
            <dl className="mt-5" aria-live="polite">
              <StatusRow name="Web app" status="connected" />
              <StatusRow name="API" status={health.api} />
              <StatusRow name="Database" status={health.database} />
            </dl>
            {health.api === 'offline' && (
              <p className="mb-4 text-chili">
                The API isn’t answering. Look for an error in the terminal where you ran{' '}
                <code>npm run dev</code>.
              </p>
            )}
            {health.database === 'offline' && (
              <p className="mb-4 text-chili">
                The API can’t reach the database. Make sure PostgreSQL is running, then
                check again.
              </p>
            )}
            <button
              type="button"
              onClick={checkAgain}
              disabled={health.api === 'checking'}
              className="min-h-12 w-full rounded-lg bg-leaf px-5 font-semibold text-white transition-colors hover:bg-leaf/90 disabled:cursor-wait disabled:opacity-60"
            >
              Check again
            </button>
          </div>
          <div className="ticket-edge" aria-hidden="true" />
        </section>
      </main>
    </div>
  );
}
