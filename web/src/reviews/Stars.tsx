const PATH =
  'M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z';

export function Star({ isFull, className }: { isFull: boolean; className: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        d={PATH}
        strokeWidth="1.5"
        strokeLinejoin="round"
        className={isFull ? 'fill-saffron stroke-ink' : 'fill-white stroke-ink'}
      />
    </svg>
  );
}

/** A rating to look at. Halves are rounded, and the exact number is read out. */
export function Stars({
  rating,
  className = 'size-5',
}: {
  rating: number;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={`${ratingText(rating)} out of 5 stars`}
      className="inline-flex gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} isFull={star <= Math.round(rating)} className={className} />
      ))}
    </span>
  );
}

export const ratingText = (rating: number) =>
  rating.toLocaleString('en-IN', { maximumFractionDigits: 1 });
export const reviewsText = (count: number) =>
  count === 1 ? '1 review' : `${count} reviews`;
