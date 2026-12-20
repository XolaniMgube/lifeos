'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase';
import { clearAll, flushEdits, hasUnsavedDrafts, hasUnsavedEdits, loadAll, sync } from '@/store/actions';
import { useStore } from '@/store/useStore';

const SYNC_EVERY = 2 * 60_000;
/** Coming back to the page fires several events at once. */
const SYNC_GAP = 10_000;
const SYNC_RETRY = 5_000;

/** Loads the signed-in user's data keeps it up to date, and tied to the current session. */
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

    // Changes from other devices: at once on coming back, otherwise every two
    // minutes. If something is being edited or saved, again a moment later.
    let last = Date.now();
    let due = last + SYNC_EVERY;
    const tick = async () => {
      if (document.visibilityState !== 'visible' || Date.now() < due) return;
      last = Date.now();
      due = last + SYNC_EVERY;
      if (!(await sync())) due = 0;
    };
    const onReturn = () => {
      if (Date.now() - last >= SYNC_GAP) due = 0;
      void tick();
    };
    const timer = setInterval(() => void tick(), SYNC_RETRY);
    const returns: [EventTarget, string][] = [[document, 'visibilitychange'], [window, 'focus'], [window, 'online']];
    returns.forEach(([target, name]) => target.addEventListener(name, onReturn));

    return () => {
      clearInterval(timer);
      returns.forEach(([target, name]) => target.removeEventListener(name, onReturn));
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, []);

  return <>{children}</>;
}
