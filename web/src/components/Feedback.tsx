export function Loading() {
  return (
    <p role="status" className="px-5 py-20 text-center text-lg opacity-70">
      Loading…
    </p>
  );
}

export function LoadFailed({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="rounded-xl bg-chili-soft p-6 text-chili">
      <p className="text-lg">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 min-h-11 rounded-lg bg-chili px-5 font-semibold text-white hover:bg-chili/90"
      >
        Try again
      </button>
    </div>
  );
}
