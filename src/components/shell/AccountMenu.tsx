'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { createClient } from '@/lib/supabase';
import { flushEdits } from '@/store/actions';
import { useStore } from '@/store/useStore';

export function useSignOut() {
  const router = useRouter();
  return async () => {
    await flushEdits();
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  };
}

export function AccountMenu() {
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const userId = useStore((s) => s.userId);
  const email = useStore((s) => s.userEmail);
  const name = useStore((s) => s.directory.profiles.find((p) => p.id === userId)?.displayName);
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const label = name ?? email ?? 'Account';
  const row = 'flex h-11 w-full items-center gap-3 rounded-control px-2.5 text-ui font-medium text-ink-secondary transition-colors hover:bg-bg-inset hover:text-ink-primary md:h-9';

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        ref={button}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Account menu"
        title={label}
        className="grid h-10 w-10 place-items-center rounded-full bg-pill text-ui font-semibold text-ink-primary transition-shadow hover:ring-2 hover:ring-accent/30"
      >
        {label.charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="animate-toast absolute right-0 top-full z-40 mt-3 w-64 rounded-card border border-line bg-bg-raised p-1.5 shadow-overlay">
          <div className="mb-1.5 border-b border-line/70 px-2.5 pb-2.5 pt-1.5">
            <p className="truncate text-ui font-semibold">{label}</p>
            {name && <p className="truncate text-2xs text-ink-tertiary">{email}</p>}
          </div>
          <Link href="/settings" onClick={() => setOpen(false)} className={row}>
            <Icon name="settings" size={16} />
            Account settings
          </Link>
          <button onClick={toggleTheme} className={row}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
            {theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
          </button>
          <button onClick={signOut} className={row}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
