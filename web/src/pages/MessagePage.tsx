import { Link } from 'react-router';
import { Brand } from '../components/Brand';

export function MessagePage({ title, message }: { title: string; message: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center px-5 py-16 sm:px-8">
      <Brand />
      <h1 className="mt-10 font-display text-4xl font-bold tracking-tight text-leaf sm:text-5xl">
        {title}
      </h1>
      <p className="mt-4 text-lg text-muted">{message}</p>
      <Link
        to="/login"
        className="mt-8 inline-flex min-h-12 items-center rounded-lg bg-leaf px-6 font-semibold text-white hover:bg-leaf/90"
      >
        Go to my page
      </Link>
    </main>
  );
}
