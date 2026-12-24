import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { ROLES } from '../auth/roles';
import { Brand } from '../components/Brand';
import { inputStyle } from '../components/form';
import { useDemo } from '../demo/DemoContext';
import { TryDemo } from '../demo/TryDemo';
import type { ApiError } from '../lib/api';

export function LoginPage() {
  const { user, sessionEnded, signIn } = useAuth();
  const demo = useDemo();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The demo's heading comes first when there is one.
  const Heading = demo ? 'h2' : 'h1';
  if (user) return <Navigate to={ROLES[user.role].home} replace />;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await signIn(String(form.get('email')), String(form.get('password')));
    } catch (failure) {
      setError((failure as ApiError).message);
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col justify-between gap-10 bg-leaf px-5 py-6 text-white sm:px-10 lg:p-12">
        <Brand />
        <p className="font-display text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          From the table to the kitchen, without the wait.
        </p>
        <p className="hidden text-white/80 lg:block">
          For restaurant admins, waiters and kitchen teams.
        </p>
      </div>

      <main className="flex items-start justify-center px-5 py-10 sm:px-10 lg:items-center">
        <div className="w-full max-w-md">
          {demo && <TryDemo demo={demo} />}
          <form onSubmit={submit}>
            <Heading
              className={`font-display font-bold tracking-tight ${demo ? 'text-2xl' : 'text-4xl'}`}
            >
              Staff sign in
            </Heading>
            {sessionEnded && !error && (
              <p role="status" className="mt-5 rounded-lg bg-saffron-soft p-4">
                Your session ended. Sign in again to continue.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-5 rounded-lg bg-chili-soft p-4 text-chili">
                {error}
              </p>
            )}
            <label className="mt-6 block font-semibold">
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                className={inputStyle}
              />
            </label>
            <label className="mt-5 block font-semibold">
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={200}
                className={inputStyle}
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="mt-7 min-h-12 w-full rounded-lg bg-saffron px-5 text-lg font-bold text-ink hover:bg-saffron/85 disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
