'use client';

import { flushEdits, hasUnsavedEdits } from '@/store/actions';
import { useUi } from '@/store/useUi';

/**
 * Reports the outcome of every save made through store/actions. `inline` is for
 * dialogs, which sit above the floating version.
 */
export function SaveIndicator({ inline = false }: { inline?: boolean }) {
  const save = useUi((s) => s.save);
  if (save.state === 'idle') return inline ? <span role="status" /> : null;
  const isError = save.state === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-center gap-2 text-xs ${isError ? 'text-danger' : 'text-ink-tertiary'} ${
        inline
          ? 'min-w-0'
          : 'fixed right-4 top-20 z-40 print:hidden md:top-24 max-w-[calc(100vw-2rem)] rounded-control bg-bg-raised px-3 py-2 shadow-overlay md:right-6'
      }`}
    >
      {save.state === 'saving' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
      <span>{save.state === 'error' ? save.message : save.state === 'saving' ? 'Saving…' : 'Saved'}</span>
      {isError && hasUnsavedEdits() && (
        <button onClick={() => void flushEdits()} className="shrink-0 font-medium text-ink-primary underline underline-offset-2">
          Retry
        </button>
      )}
    </div>
  );
}
