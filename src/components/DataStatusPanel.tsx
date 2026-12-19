'use client';

export function DataStatusPanel({
  status,
  error,
}: {
  status: 'loading' | 'ready' | 'error';
  error?: string | null;
}) {
  if (status === 'ready') return null;

  if (status === 'error') {
    return (
      <div role="alert" className="card p-6">
        <p className="section-title">Your data could not be loaded</p>
        <p className="mt-1 text-sm text-ink-tertiary">{error || 'Check your connection and try again.'}</p>
        <button onClick={() => window.location.reload()} className="btn btn-quiet mt-4">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      <div className="mb-6 h-8 w-48 animate-pulse rounded-control bg-bg-surface" />
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="card h-14 animate-pulse" />
      ))}
    </div>
  );
}
