'use client';

import { useEffect, useState } from 'react';
import { useUi } from '@/store/useUi';

/** Confirms a one-click change. Waits while the pointer or focus is on it. */
export function Toast() {
  const toast = useUi((s) => s.toast);
  const setToast = useUi((s) => s.setToast);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast, held, setToast]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex print:hidden justify-center px-4 md:bottom-6">
      {toast && (
        <div
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className="animate-toast pointer-events-auto flex items-center gap-1 rounded-control bg-ink-primary py-1 pl-4 pr-1 text-ui text-bg-raised shadow-overlay"
        >
          {toast.message}
          <button
            onClick={() => {
              toast.undo();
              setToast(null);
              setHeld(false);
            }}
            className="ml-2 h-9 rounded-[7px] px-3 font-semibold underline-offset-2 hover:underline focus-visible:outline-bg-raised"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
