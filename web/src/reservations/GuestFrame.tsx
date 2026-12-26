import type { ReactNode } from 'react';

interface GuestFrameProps {
  restaurant?: ReactNode;
  title: string;
  children: ReactNode;
}

/** The frame around the pages where guests book. */
export function GuestFrame({ restaurant, title, children }: GuestFrameProps) {
  return (
    <>
      <header className="bg-leaf px-5 pt-8 pb-7 text-white">
        <div className="mx-auto max-w-2xl">
          <p className="min-h-7 text-lg break-words text-white/85">{restaurant}</p>
          <h1 className="font-display text-4xl font-bold tracking-tight">{title}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-7">{children}</main>
    </>
  );
}
