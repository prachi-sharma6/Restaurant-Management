import { type SubmitEvent, useState } from 'react';
import { inputStyle, primaryButton } from '../components/form';
import { useAction } from '../orders/useAction';
import { Star } from './Stars';

export interface NewReview {
  rating: number;
  comment: string;
}

interface ReviewFormProps {
  title: string;
  send: (review: NewReview) => Promise<unknown>;
}

export function ReviewForm({ title, send }: ReviewFormProps) {
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [isSent, setIsSent] = useState(false);

  if (isSent) {
    return (
      <p
        role="status"
        className="my-8 rounded-lg bg-leaf-soft p-4 text-lg font-semibold text-leaf"
      >
        Thank you for your review.
      </p>
    );
  }
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const comment = String(new FormData(event.currentTarget).get('comment'));
    void run(async () => {
      await send({ rating, comment });
      setIsSent(true);
    });
  };
  return (
    <form
      onSubmit={submit}
      aria-labelledby="review-title"
      className="my-8 rounded-xl border border-line bg-surface p-5"
    >
      <h2 id="review-title" className="font-display text-2xl font-bold">
        {title}
      </h2>
      <fieldset className="mt-3">
        <legend className="font-semibold">Your rating</legend>
        <div className="mt-1 -ml-1.5 flex">
          {[1, 2, 3, 4, 5].map((star) => (
            <label
              key={star}
              className="cursor-pointer rounded-lg p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-leaf"
            >
              <input
                type="radio"
                name="rating"
                required
                checked={rating === star}
                onChange={() => setRating(star)}
                className="sr-only"
              />
              <Star isFull={star <= rating} className="size-9" />
              <span className="sr-only">{star === 1 ? '1 star' : `${star} stars`}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 block font-semibold">
        What should others know? (optional)
        <textarea
          name="comment"
          rows={3}
          maxLength={500}
          className={`${inputStyle} py-3`}
        />
      </label>
      <p className="mt-2 text-muted">Everyone can read this, without your name.</p>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-4 text-chili">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || rating === 0}
        className={`${primaryButton} mt-5`}
      >
        {busy ? 'Sending…' : 'Send review'}
      </button>
    </form>
  );
}
