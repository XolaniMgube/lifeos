'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { createTask, type NewTask } from '@/store/actions';

/** Type, press Enter, keep typing. Uses the surrounding list's defaults. */
export function InlineAdd({ defaults, placeholder }: { defaults: Omit<NewTask, 'title'>; placeholder: string }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    if (await createTask({ ...defaults, title: title.trim() })) setTitle('');
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex h-12 items-center gap-3 px-3.5 transition-colors duration-150 focus-within:bg-bg-raised hover:bg-bg-raised">
      <Icon name="plus" size={18} className="text-accent" />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={title}
        readOnly={busy}
        onChange={(e) => setTitle(e.target.value)}
        className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-tertiary focus-visible:outline-none"
      />
      {title.trim() && (
        <button type="submit" disabled={busy} className="btn btn-primary !h-8">Add</button>
      )}
    </form>
  );
}
