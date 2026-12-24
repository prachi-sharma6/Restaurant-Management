import { type ReactNode, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { type Demo, DemoContext } from './DemoContext';

const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

/** Asks whether this is the public demo, and says so on every page if it is. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const [demo, setDemo] = useState<Demo | null>(null);
  const nextResetAt = demo?.nextResetAt;

  useEffect(() => {
    let active = true;
    const load = () =>
      api<{ demo: Demo | null }>('/demo')
        .then((answer) => active && setDemo(answer.demo ?? null))
        // Everything else works without the demo's extras.
        .catch(() => {});

    if (!nextResetAt) {
      void load();
      return () => {
        active = false;
      };
    }
    // After a reset, show the next time. The extra seconds allow for clocks that differ.
    const wait = Math.max(Date.parse(nextResetAt) - Date.now(), 0) + 5_000;
    const timer = setTimeout(() => void load(), wait);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [nextResetAt]);

  return (
    <DemoContext value={demo}>
      {demo && (
        <aside
          aria-label="About this demo"
          className="bg-saffron-soft px-5 py-2.5 text-center text-ink print:hidden"
        >
          This demo is shared, so don’t enter real details. Everything is reset at{' '}
          {clock.format(new Date(demo.nextResetAt))}.
        </aside>
      )}
      {children}
    </DemoContext>
  );
}
