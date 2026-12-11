export default function Loading() {
  return (
    <div
      className="flex w-full flex-col gap-3 pt-2"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Loading</span>
      <div
        className="h-5 w-44 animate-pulse rounded bg-surface-subtle"
        aria-hidden="true"
      />
      <div
        className="h-9 w-full max-w-2xl animate-pulse rounded bg-surface-subtle"
        aria-hidden="true"
      />
      <div className="mt-2 space-y-2" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-10 w-full animate-pulse rounded bg-surface-subtle"
          />
        ))}
      </div>
    </div>
  );
}
