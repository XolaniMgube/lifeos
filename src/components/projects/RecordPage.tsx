'use client';

// The frame shared by the project and client pages.

import Link from 'next/link';
import { useState } from 'react';
import { Confirm } from '@/components/ui/Confirm';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page } from '@/components/ui/Page';

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="-ml-1 mb-1 inline-flex h-8 items-center gap-1 rounded-control px-1 text-xs font-medium text-ink-tertiary hover:text-ink-primary">
      <Icon name="chevron" size={14} className="rotate-90" />
      {label}
    </Link>
  );
}

/** A page title you can type in. An empty name is never saved. */
export function NameField({ label, name, disabled, onChange }: { label: string; name: string; disabled: boolean; onChange: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <h1 className="display-font text-2xl leading-8 md:text-[1.75rem] md:leading-9">
      <textarea
        aria-label={label}
        rows={1}
        maxLength={120}
        readOnly={disabled}
        value={draft ?? name}
        onChange={(e) => {
          const next = e.target.value.replace(/\n/g, ' ');
          setDraft(next);
          if (next.trim()) onChange(next.trim());
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
        onBlur={() => setDraft(null)}
        className="-mx-2 block w-[calc(100%+1rem)] resize-none rounded-control [field-sizing:content] bg-transparent px-2 py-0.5 tracking-[inherit] hover:bg-bg-inset/60 focus:bg-bg-inset/60 focus:outline-none"
      />
    </h1>
  );
}

export function Missing({ noun, href }: { noun: string; href: string }) {
  return (
    <Page>
      <div className="card">
        <Empty title={`This ${noun} does not exist, or it was deleted.`}>
          <Link href={href} className="btn btn-quiet">See all {noun}s</Link>
        </Empty>
      </div>
    </Page>
  );
}

export function DeleteRecord({ noun, keeps, onDelete }: { noun: string; keeps: string; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  return confirming ? (
    <Confirm danger message={`Delete this ${noun}? ${keeps} This cannot be undone.`} action={`Delete ${noun}`} onCancel={() => setConfirming(false)} onConfirm={() => void onDelete()} />
  ) : (
    <button onClick={() => setConfirming(true)} className="btn btn-danger">Delete {noun}</button>
  );
}

/** Type a name, press Enter, and fill in the rest on its own page. */
export function AddRecord({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        await onAdd(name.trim());
        setBusy(false);
      }}
      className="card mb-5 flex h-12 items-center gap-3 overflow-hidden px-3.5 transition-colors duration-150 focus-within:bg-bg-raised hover:bg-bg-raised"
    >
      <Icon name="plus" size={18} className="text-accent" />
      <input
        aria-label={label}
        placeholder={label}
        maxLength={120}
        value={name}
        readOnly={busy}
        onChange={(e) => setName(e.target.value)}
        className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-tertiary focus-visible:outline-none"
      />
      {name.trim() && <button type="submit" disabled={busy} className="btn btn-primary !h-8">Add</button>}
    </form>
  );
}
