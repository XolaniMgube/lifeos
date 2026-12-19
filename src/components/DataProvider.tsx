'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase';
import { clearAll, flushEdits, hasUnsavedDrafts, hasUnsavedEdits, loadAll } from '@/store/actions';
import { useStore } from '@/store/useStore';

/** Loads the signed-in user's data and keeps it tied to the current session. */
export function DataProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const supabase = createClient();
    let loadedFor: string | null = null;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      if (user) {
        // Supabase repeats SIGNED_IN whenever the tab regains focus; only a
        // different account needs a fresh load. Deferred because calling
        // Supabase inside this callback can deadlock its auth lock.
        if (loadedFor === user.id) return;
        loadedFor = user.id;
        setTimeout(() => void loadAll(user.id, user.email ?? null), 0);
      } else if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        loadedFor = null;
        clearAll();
        useStore.getState().setDataStatus('ready');
      }
    });

    // Do not lose edits still waiting on the typing delay.
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flushEdits();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (hasUnsavedEdits() || hasUnsavedDrafts()) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onLeave);

    return () => {
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, []);

  return <>{children}</>;
}
