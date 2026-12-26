import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { ROLES } from '../auth/roles';
import { Brand } from '../components/Brand';
import { useDemo } from '../demo/DemoContext';
import { TryDemo } from '../demo/TryDemo';
import { RoomPicture } from '../rooms/RoomPicture';
import { DISHES } from './dishes';
import { Thali } from './Thali';
import { Ticket } from './Ticket';

const CODE = 'https://github.com/prachi-sharma6/Restaurant-Management';

/** Where the visitor's order is. It only lives in this page and is never sent anywhere. */
const STAGES = ['CHOOSING', 'SENT', 'COOKING', 'READY', 'SERVED', 'PAID'] as const;
type Stage = (typeof STAGES)[number];
const reached = (stage: Stage, goal: Stage) =>
  STAGES.indexOf(stage) >= STAGES.indexOf(goal);

const PHONE: Record<Stage, { title: string; text: string }> = {
  CHOOSING: { title: 'Not sent yet', text: 'Send your ticket from the thali above.' },
  SENT: { title: 'Sent to the kitchen', text: 'The kitchen has your order.' },
  COOKING: { title: 'Being cooked', text: 'You started cooking, and this phone knew.' },
  READY: { title: 'On its way to you', text: 'The waiter has been told.' },
  SERVED: { title: 'Served', text: 'Enjoy your meal.' },
  PAID: { title: 'Thank you', text: 'The bill is paid.' },
};

const BUSY_NIGHT = [
  {
    trouble: 'Forty people book the same time. There are four tables.',
    answer:
      'Exactly four get one. The database itself refuses the fifth, however close together they click.',
  },
  {
    trouble: 'The signal drops, and a phone sends the order twice.',
    answer:
      'The kitchen gets one ticket. In a load test, 1,000 orders were each sent twice and saved once.',
  },
  {
    trouble: 'Someone at one restaurant tries to open another’s data.',
    answer:
      'They get the same answer as for something that doesn’t exist. Tests try it with real IDs.',
  },
];

const actionButton =
  'min-h-12 w-full rounded-lg bg-leaf px-5 text-lg font-bold text-white hover:bg-leaf/90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted';
const bigHeading =
  'font-display text-5xl leading-[0.95] font-extrabold tracking-tight text-balance sm:text-7xl';

export function LandingPage() {
  const { user } = useAuth();
  const demo = useDemo();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState(['Palak Paneer', 'Butter Naan']);
  const [stage, setStage] = useState<Stage>('CHOOSING');
  const thali = useRef<HTMLElement>(null);
  const kitchen = useRef<HTMLHeadingElement>(null);

  const order = DISHES.filter(({ name }) => chosen.includes(name));
  const isSent = reached(stage, 'SENT');

  const goTo = (element: HTMLElement | null) => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth' });
  };

  const toggle = (dish: string) => {
    // A changed order is a new order.
    setStage('CHOOSING');
    setChosen((now) =>
      now.includes(dish) ? now.filter((name) => name !== dish) : [...now, dish],
    );
  };

  const send = () => {
    setStage('SENT');
    goTo(kitchen.current);
  };

  const startAgain = () => {
    setStage('CHOOSING');
    goTo(thali.current);
  };

  return (
    <main className="overflow-x-clip">
      {/* 1. The guest */}
      <section
        ref={thali}
        tabIndex={-1}
        aria-label="Choose your dishes"
        className="bg-saffron outline-none"
      >
        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Brand />
          <Link
            to={user ? ROLES[user.role].home : '/login'}
            className="inline-flex min-h-11 items-center rounded-lg border-2 border-ink px-4 font-bold whitespace-nowrap hover:bg-ink hover:text-white"
          >
            {user ? `Open ${ROLES[user.role].label}` : 'Staff sign in'}
          </Link>
        </header>

        <div className="mx-auto grid max-w-7xl gap-x-12 px-5 pb-16 sm:px-8 lg:grid-cols-[5fr_6fr] lg:pb-24">
          <div className="relative z-10 pt-4 lg:pt-14">
            <h1 className="font-display text-[clamp(3.2rem,6.4vw,6rem)] leading-[0.88] font-extrabold tracking-[-0.045em]">
              <span className="block">Tap the thali.</span> Run the restaurant.
            </h1>
            <p className="mt-6 max-w-lg text-lg font-medium sm:text-xl">
              DineFlow carries an order from a guest’s phone to the kitchen, the waiter
              and the bill. Choose your dishes and follow your own ticket.
            </p>
            {demo && (
              <p className="mt-4 flex flex-wrap gap-x-7">
                {[
                  [demo.restaurantPath, 'Visit the restaurant as a customer'],
                  ['#try-demo', 'Go to the live demo'],
                ].map(([href, text]) => (
                  <a
                    key={href}
                    href={href}
                    className="inline-flex min-h-11 items-center font-bold underline decoration-2 underline-offset-4 hover:decoration-4"
                  >
                    {text}
                  </a>
                ))}
              </p>
            )}
          </div>

          <div className="relative mt-14 lg:sticky lg:top-6 lg:row-span-2 lg:mt-6 lg:self-start">
            <Thali chosen={chosen} onToggle={toggle} />
          </div>

          <div className="relative z-10 mx-auto mt-12 w-full max-w-sm lg:mx-0 lg:mt-10 lg:-rotate-2">
            <Ticket title="Table T1" note="Your order" dishes={order} withPrices>
              <button
                type="button"
                disabled={order.length === 0}
                onClick={send}
                className={`${actionButton} mt-5`}
              >
                Send to the kitchen
              </button>
            </Ticket>
          </div>
        </div>
      </section>

      {/* 2. The cook */}
      <section className="bg-leaf pb-20 text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2
            ref={kitchen}
            tabIndex={-1}
            className={`${bigHeading} max-w-3xl pt-16 outline-none sm:pt-20`}
          >
            Now you’re the cook.
          </h2>
          <p className="mt-5 max-w-xl text-lg text-white/85 sm:text-xl">
            Your ticket is on the rail. Press its button and watch the guest’s phone: it
            changes without anyone reloading it.
          </p>
        </div>

        <div className="relative mt-12">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-5 bg-linear-to-b from-[#f3f5f4] via-[#a5afab] to-[#6f7a75] shadow-lg"
          />
          <div className="mx-auto grid max-w-7xl justify-items-center gap-12 px-5 pt-3 sm:px-8 md:grid-cols-[1fr_auto] md:gap-16">
            <div className="flex w-full max-w-2xl items-start justify-center gap-6 lg:justify-between">
              <div
                aria-hidden="true"
                className="hidden w-56 rotate-1 brightness-60 lg:block"
              >
                <Ticket
                  title="T3"
                  note="6 min"
                  dishes={DISHES.filter(({ name }) => /Dal|Tikka/.test(name))}
                />
              </div>
              <div
                key={isSent ? 'sent' : 'waiting'}
                className={`w-full max-w-sm ${isSent ? 'ticket-lands' : ''}`}
              >
                <Ticket title="T1" note={isSent ? 'Just now' : 'Waiting'} dishes={order}>
                  <div className="mt-4">
                    {!isSent && (
                      <button
                        type="button"
                        disabled={order.length === 0}
                        onClick={() => setStage('SENT')}
                        className={actionButton}
                      >
                        Send this order
                      </button>
                    )}
                    {stage === 'SENT' && (
                      <button
                        type="button"
                        onClick={() => setStage('COOKING')}
                        className={actionButton}
                      >
                        Start cooking
                      </button>
                    )}
                    {stage === 'COOKING' && (
                      <button
                        type="button"
                        onClick={() => setStage('READY')}
                        className={actionButton}
                      >
                        Ready to serve
                      </button>
                    )}
                    {reached(stage, 'READY') && (
                      <p className="rounded-lg bg-leaf-soft p-3 text-center font-semibold">
                        Done. It’s with the waiter now.
                      </p>
                    )}
                  </div>
                </Ticket>
              </div>
            </div>

            <div className="mt-6 w-64 rounded-[2.2rem] border-[9px] border-ink bg-paper text-ink shadow-2xl">
              <p className="rounded-t-[1.6rem] bg-saffron px-5 pt-6 pb-4">
                <span className="block text-sm font-semibold">Table T1</span>
                <span className="font-display text-2xl font-bold">Saffron Court</span>
              </p>
              <div role="status" className="min-h-40 px-5 py-6">
                <p className="font-display text-2xl leading-tight font-bold text-leaf">
                  {PHONE[stage].title}
                </p>
                <p className="mt-2 text-muted">{PHONE[stage].text}</p>
              </div>
              <div aria-hidden="true" className="flex gap-1.5 px-5 pb-7">
                {(['SENT', 'COOKING', 'READY', 'SERVED'] as const).map((goal) => (
                  <span
                    key={goal}
                    className={`h-2 flex-1 rounded-full ${reached(stage, goal) ? 'bg-leaf' : 'bg-line'}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. The waiter */}
      <section className="bg-chili-soft">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:py-28">
          <div className="order-last mx-auto w-full max-w-sm rotate-2 lg:order-first">
            <div className="relative">
              <Ticket title="Bill" note="Table T1" dishes={order} withPrices>
                <div className="mt-5">
                  {!reached(stage, 'READY') && (
                    <button type="button" disabled className={actionButton}>
                      Waiting for the kitchen
                    </button>
                  )}
                  {stage === 'READY' && (
                    <button
                      type="button"
                      onClick={() => setStage('SERVED')}
                      className={actionButton}
                    >
                      Mark as served
                    </button>
                  )}
                  {stage === 'SERVED' && (
                    <button
                      type="button"
                      onClick={() => setStage('PAID')}
                      className={actionButton}
                    >
                      Payment received
                    </button>
                  )}
                  {stage === 'PAID' && (
                    <button type="button" onClick={startAgain} className={actionButton}>
                      Order something else
                    </button>
                  )}
                </div>
              </Ticket>
              {stage === 'PAID' && (
                <p
                  role="status"
                  className="stamp absolute top-3 left-[34%] -rotate-12 rounded-lg border-4 border-chili px-3 font-display text-4xl font-extrabold text-chili"
                >
                  Paid
                </p>
              )}
            </div>
          </div>
          <div>
            <h2 className={bigHeading}>The waiter carries plates, not a notepad.</h2>
            <p className="mt-5 max-w-lg text-lg sm:text-xl">
              When the kitchen says a dish is ready, the waiter’s phone says so too. The
              bill has been adding itself up since the first naan.
            </p>
          </div>
        </div>
      </section>

      {/* 4. The guest who stays */}
      <section className="bg-leaf-soft">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:py-28">
          <div>
            <h2 className={bigHeading}>Too full to go home? Stay the night.</h2>
            <p className="mt-5 max-w-lg text-lg sm:text-xl">
              Choose your dates and see which rooms are free, at what price, for the whole
              stay. The room you book is yours: nobody else can get it.
            </p>
            <Link
              to="/stays"
              className="mt-8 inline-flex min-h-12 items-center rounded-lg bg-leaf px-6 text-lg font-bold text-white hover:bg-leaf/90"
            >
              Find a room
            </Link>
          </div>
          <div className="overflow-hidden rounded-2xl shadow-xl">
            <RoomPicture name="Terrace Suite" sleeps={3} hasView hasBalcony />
          </div>
        </div>
      </section>

      {/* 5. The real thing */}
      {demo && (
        <section className="mx-auto grid max-w-7xl gap-10 px-5 pt-20 pb-12 sm:px-8 lg:grid-cols-2 lg:pt-28">
          <div>
            <p className={bigHeading}>That was the taster. The full menu is live.</p>
            <p className="mt-5 max-w-md text-lg text-muted">
              Everything here is the working app with its own database. Open the guest
              page and the kitchen side by side to see it best.
            </p>
          </div>
          <TryDemo
            demo={demo}
            heading="h2"
            onSignedIn={(role) => void navigate(ROLES[role].home)}
          />
        </section>
      )}

      {/* 6. For people who build software */}
      <section className="bg-ink text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 className={`${bigHeading} max-w-4xl`}>
            Built for the night it all goes wrong.
          </h2>
          <dl className="mt-14 border-t border-white/25">
            {BUSY_NIGHT.map(({ trouble, answer }) => (
              <div
                key={trouble}
                className="grid gap-3 border-b border-white/25 py-8 md:grid-cols-2 md:gap-12"
              >
                <dt className="font-display text-2xl leading-tight font-bold text-balance text-saffron sm:text-3xl">
                  {trouble}
                </dt>
                <dd className="max-w-xl text-lg text-white/85">{answer}</dd>
              </div>
            ))}
          </dl>
          <footer className="mt-14 flex flex-wrap items-center justify-between gap-6">
            <p>Designed and built by Prachi Sharma.</p>
            <a
              href={CODE}
              className="inline-flex min-h-12 items-center rounded-lg bg-saffron px-6 text-lg font-bold text-ink hover:bg-saffron/85"
            >
              Read the code on GitHub
            </a>
          </footer>
        </div>
      </section>
    </main>
  );
}
