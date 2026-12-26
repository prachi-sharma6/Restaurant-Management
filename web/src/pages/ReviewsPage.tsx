import { quietButton } from '../components/form';
import { Workspace } from '../components/Workspace';
import { api } from '../lib/api';
import type { Change } from '../lib/useLoaded';
import { useAction } from '../orders/useAction';
import { formatDay } from '../reservations/format';
import { ratingText, reviewsText, Stars } from '../reviews/Stars';

interface Review {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  isHidden: boolean;
  isStay: boolean;
}
interface ReviewsData {
  average: number | null;
  count: number;
  reviews: Review[];
}

function ReviewRow({ review, change }: { review: Review; change: Change }) {
  const { busy, error, run } = useAction();
  const { id, rating, comment, createdAt, isHidden, isStay } = review;
  const toggle = () =>
    run(() =>
      change(() =>
        api(`/reviews/${id}`, { method: 'PATCH', json: { isHidden: !isHidden } }),
      ),
    );
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="flex flex-wrap items-center gap-x-3 text-lg">
          <Stars rating={rating} />
          <span className="text-muted">
            {isStay ? 'Hotel guest' : 'Restaurant guest'}, {formatDay(createdAt)}
          </span>
        </p>
        {comment && (
          <button type="button" disabled={busy} onClick={toggle} className={quietButton}>
            {isHidden ? 'Show comment' : 'Hide comment'}
          </button>
        )}
      </div>
      {comment && (
        <p
          className={`mt-1 text-lg break-words ${isHidden ? 'text-muted line-through' : ''}`}
        >
          {comment}
        </p>
      )}
      {isHidden && <p className="mt-1 text-muted">Hidden from your page</p>}
      {error && (
        <p role="alert" className="mt-2 text-chili">
          {error}
        </p>
      )}
    </li>
  );
}

export function ReviewsPage() {
  return (
    <Workspace<ReviewsData> path="/reviews" title="Reviews">
      {({ average, count, reviews }, change) =>
        average === null ? (
          <p className="text-lg">
            No reviews yet. Guests can write one after they have paid, or during a stay.
          </p>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-display text-5xl font-bold text-leaf tabular-nums">
                {ratingText(average)}
              </span>
              <Stars rating={average} className="size-7" />
              <span className="text-lg text-muted">{reviewsText(count)}</span>
            </p>
            <p className="mt-3 text-lg">
              You can hide a comment. Its stars still count, so guests can trust the
              average.
            </p>
            <ul className="mt-6 divide-y divide-line rounded-xl border border-line bg-surface px-5">
              {reviews.map((review) => (
                <ReviewRow key={review.id} review={review} change={change} />
              ))}
            </ul>
          </>
        )
      }
    </Workspace>
  );
}
