import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Brand } from '../components/Brand';
import { DietMark } from '../components/DietMark';
import { LoadFailed, Loading } from '../components/Feedback';
import { inputStyle } from '../components/form';
import { useDemo } from '../demo/DemoContext';
import { Thali } from '../landing/Thali';
import { useLoaded } from '../lib/useLoaded';
import { DishPicture } from '../menu/DishPicture';
import { type Category, type Dish, formatPrice } from '../menu/menu';
import { searchByName } from '../menu/search';
import { RoomPicture } from '../rooms/RoomPicture';
import { formatDay } from '../reservations/format';
import { ratingText, reviewsText, Stars } from '../reviews/Stars';
import { AMENITIES, type Amenity, guestsText } from '../rooms/rooms';

interface Home {
  restaurant: string;
  city: string;
  address: string;
  takesReservations: boolean;
  categories: Category[];
  /** Ids of the dishes guests order most, best first. */
  popular: string[];
  rooms: {
    id: string;
    name: string;
    description: string;
    beds: string;
    sleeps: number;
    pricePaise: number;
    weekendPricePaise: number | null;
    amenities: Amenity[];
  }[];
  reviews: {
    average: number | null;
    count: number;
    latest: {
      id: string;
      rating: number;
      comment: string;
      createdAt: string;
      isStay: boolean;
    }[];
  };
}

const title =
  'font-display text-4xl leading-none font-extrabold tracking-tight text-balance sm:text-5xl';
const solidLink =
  'inline-flex min-h-13 items-center rounded-lg bg-saffron px-6 text-lg font-bold text-ink hover:bg-saffron/85';
const outlineLink =
  'inline-flex min-h-13 items-center rounded-lg border-2 border-current px-6 text-lg font-bold hover:bg-white/10';

const STEPS = [
  [
    'Scan',
    'Point your camera at the code on your table. There is no app and no account.',
  ],
  ['Choose', 'Search the menu, add dishes and leave a note for the kitchen.'],
  ['Follow', 'See when your food is being cooked and when it is on its way.'],
];

function DishPhoto({
  dish,
  slug,
  className,
}: {
  dish: Dish;
  slug: string;
  className: string;
}) {
  if (!dish.photoId) return <DishPicture name={dish.name} className={className} />;
  return (
    <img
      src={`/api/booking/restaurants/${encodeURIComponent(slug)}/photos/${dish.photoId}`}
      alt=""
      loading="lazy"
      className={`shrink-0 rounded-xl object-cover ${className}`}
    />
  );
}

function Menu({ categories, slug }: { categories: Category[]; slug: string }) {
  const [typed, setTyped] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const isSearching = typed.trim() !== '';
  const current = categories.find(({ id }) => id === categoryId) ?? categories[0]!;
  const shown = isSearching
    ? searchByName(
        typed,
        categories.flatMap(({ dishes }) => dishes),
      )
    : current.dishes;

  return (
    <section
      aria-labelledby="menu"
      className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20"
    >
      <div className="grid items-end gap-6 md:grid-cols-[1fr_22rem]">
        <h2 id="menu" tabIndex={-1} className={`${title} scroll-mt-8 outline-none`}>
          The menu
        </h2>
        <input
          type="search"
          aria-label="Search dishes"
          placeholder="Search dishes, such as paneer"
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className={inputStyle}
        />
      </div>
      {isSearching ? (
        <p role="status" className="mt-6 min-h-11 text-lg text-muted">
          {shown.length === 0
            ? 'No dish matches this. Try a shorter word.'
            : `${shown.length} ${shown.length === 1 ? 'dish' : 'dishes'} found`}
        </p>
      ) : (
        <div
          role="group"
          aria-label="Part of the menu"
          className="mt-6 flex flex-wrap gap-2"
        >
          {categories.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === current.id}
              onClick={() => setCategoryId(id)}
              className="min-h-11 rounded-lg border border-muted/60 px-4 font-semibold hover:bg-leaf-soft aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-white"
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <ul className="mt-6 grid gap-x-12 md:grid-cols-2">
        {shown.map((dish) => (
          <li key={dish.id} className="flex gap-4 border-t border-line py-4">
            <DishPhoto dish={dish} slug={slug} className="size-20" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-4">
                <h3 className="flex min-w-0 items-start gap-2 text-lg font-semibold">
                  <span className="mt-1 flex">
                    <DietMark diet={dish.diet} />
                  </span>
                  <span className="min-w-0 break-words">{dish.name}</span>
                </h3>
                <p className="shrink-0 text-lg font-semibold tabular-nums">
                  {formatPrice(dish.pricePaise)}
                </p>
              </div>
              <p className="mt-1 break-words text-muted">{dish.description}</p>
              {!dish.isAvailable && (
                <p className="font-semibold text-chili">Sold out today</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HomeView({ data, slug }: { data: Home; slug: string }) {
  const demo = useDemo();
  const { restaurant, city, address, categories, rooms, reviews } = data;
  const dishes = categories.flatMap((category) => category.dishes);
  const isVeg = dishes.length > 0 && dishes.every(({ diet }) => diet === 'VEG');
  const popular = data.popular.flatMap(
    (id) => dishes.find((dish) => dish.id === id) ?? [],
  );
  // Only the public demo has a table that visitors may sit at from home.
  const tablePath = demo?.restaurantPath === `/r/${slug}` ? demo.guestPath : null;

  return (
    <>
      <header className="overflow-clip bg-leaf text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Link to="/" className="inline-flex min-h-11 items-center py-5">
            <Brand />
          </Link>
          <div className="grid items-center gap-10 pt-6 pb-16 lg:grid-cols-[6fr_5fr] lg:pb-20">
            <div className="relative z-10">
              <h1 className="font-display text-6xl leading-[0.9] font-extrabold tracking-tight text-balance break-words sm:text-8xl">
                {restaurant}
              </h1>
              <p className="mt-6 max-w-lg text-xl text-white/85">
                {isVeg ? 'A pure vegetarian kitchen' : 'A kitchen worth the trip'}
                {city && ` in ${city}`}
                {rooms.length > 0 && ', with rooms upstairs for the night'}.
              </p>
              {reviews.average !== null && (
                <p className="mt-4 flex flex-wrap items-center gap-x-3 text-lg font-semibold">
                  <Stars rating={reviews.average} />
                  {ratingText(reviews.average)} from {reviewsText(reviews.count)}
                </p>
              )}
              <div className="mt-8 flex flex-wrap gap-3">
                {data.takesReservations && (
                  <Link to={`/book/${slug}`} className={solidLink}>
                    Book a table
                  </Link>
                )}
                {rooms.length > 0 && (
                  <Link to={`/stays?place=${slug}`} className={outlineLink}>
                    Book a room
                  </Link>
                )}
                {dishes.length > 0 && (
                  <a href="#menu" className={outlineLink}>
                    See the menu
                  </a>
                )}
              </div>
            </div>
            <div className="mx-auto w-full max-w-md lg:max-w-none">
              <Thali />
            </div>
          </div>
        </div>
      </header>
      <main>
        {popular.length > 0 && (
          <section aria-labelledby="popular" className="bg-saffron">
            <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
              <h2 id="popular" className={title}>
                What everyone orders
              </h2>
              <ol className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
                {popular.map((dish) => (
                  <li key={dish.id}>
                    <DishPhoto dish={dish} slug={slug} className="aspect-square w-full" />
                    <p className="mt-3 text-lg leading-tight font-bold break-words">
                      {dish.name}
                    </p>
                    <p className="font-semibold tabular-nums">
                      {formatPrice(dish.pricePaise)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {dishes.length > 0 && <Menu categories={categories} slug={slug} />}

        <section aria-labelledby="scan" className="bg-chili-soft">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-20">
            <div>
              <h2 id="scan" className={title}>
                Order from your seat.
              </h2>
              {tablePath && (
                <a href={tablePath} className={`${solidLink} mt-8`}>
                  Sit at a demo table
                </a>
              )}
            </div>
            <ol className="divide-y divide-ink/20 border-y border-ink/20">
              {STEPS.map(([name, text]) => (
                <li key={name} className="grid gap-1 py-5 sm:grid-cols-[7rem_1fr]">
                  <h3 className="font-display text-2xl leading-tight font-bold">
                    {name}
                  </h3>
                  <p className="text-lg">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {rooms.length > 0 && (
          <section
            aria-labelledby="rooms"
            className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20"
          >
            <h2 id="rooms" className={title}>
              Stay the night
            </h2>
            <p className="mt-4 max-w-2xl text-lg">
              Every room has a code to scan, so breakfast or a late snack comes to your
              door.
            </p>
            <ul className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {rooms.map((room) => (
                <li
                  key={room.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface"
                >
                  <div className="h-48">
                    <RoomPicture
                      name={room.name}
                      sleeps={room.sleeps}
                      hasView={room.amenities.includes('VIEW')}
                      hasBalcony={room.amenities.includes('BALCONY')}
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display text-2xl font-bold break-words text-leaf">
                      {room.name}
                    </h3>
                    <p className="mt-1 break-words text-muted">{room.description}</p>
                    <p className="mt-3">
                      {room.beds}, up to {guestsText(room.sleeps)}
                    </p>
                    <p className="mt-1">
                      {room.amenities.map((amenity) => AMENITIES[amenity]).join(', ')}
                    </p>
                    <p className="mt-auto pt-5">
                      <span className="font-display text-3xl font-bold tabular-nums">
                        {formatPrice(room.pricePaise)}
                      </span>{' '}
                      a night
                      {room.weekendPricePaise && (
                        <span className="block text-muted">
                          {formatPrice(room.weekendPricePaise)} on Friday and Saturday
                        </span>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <Link to={`/stays?place=${slug}`} className={`${solidLink} mt-8`}>
              Check free dates
            </Link>
          </section>
        )}
        {reviews.latest.length > 0 && (
          <section aria-labelledby="reviews" className="bg-leaf-soft">
            <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
              <h2 id="reviews" className={title}>
                What guests say
              </h2>
              <p className="mt-4 text-lg">
                Only people who paid a bill or stayed the night can write here.
                {demo && ' The first reviews in this demo are made up.'}
              </p>
              <ul className="mt-8 grid gap-x-12 md:grid-cols-2">
                {reviews.latest.map(({ id, rating, comment, createdAt, isStay }) => (
                  <li key={id} className="border-t border-ink/20 py-5">
                    <Stars rating={rating} />
                    <p className="mt-2 text-lg break-words">{comment}</p>
                    <p className="mt-1">
                      {isStay ? 'Hotel guest' : 'Restaurant guest'},{' '}
                      {formatDay(createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </main>
      <footer className="bg-ink text-white [&_:focus-visible]:outline-white">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
          <p className="font-display text-2xl font-bold">{restaurant}</p>
          {address && <p className="mt-1 text-white/85">{address}</p>}
        </div>
      </footer>
    </>
  );
}

/** A restaurant's own page: its menu, tables and rooms in one place, for people at home. */
export function RestaurantPage() {
  const { slug = '' } = useParams();
  const { state, retry } = useLoaded<Home>(
    `/booking/restaurants/${encodeURIComponent(slug)}/home`,
  );
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'failed') {
    return (
      <main className="mx-auto max-w-xl px-5 py-20">
        <LoadFailed message={state.message} onRetry={retry} />
      </main>
    );
  }
  return <HomeView key={slug} data={state.data} slug={slug} />;
}
