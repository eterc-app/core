export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md space-y-3 bg-background p-8 text-center">
        <h1 className="text-xl font-semibold">You are offline</h1>
        <p className="text-sm text-muted-foreground">
          This page is not available yet. Cached pages and the app shell will
          continue to work while the connection is unavailable.
        </p>
        <a
          href="/app"
          className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm"
        >
          Try the app shell
        </a>
      </div>
    </main>
  );
}
