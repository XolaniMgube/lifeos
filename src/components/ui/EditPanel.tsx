'use client';

import { useState } from 'react';
import { SaveIndicator } from '@/components/SaveIndicator';
import { Confirm } from '@/components/ui/Confirm';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';

/** A side panel that saves only when asked, and warns before losing changes. */
export function EditPanel({
  title,
  noun,
  dirty,
  onSave,
  onDelete,
  onClose,
  children,
}: {
  title: string;
  noun: string;
  dirty: boolean;
  onSave: () => Promise<boolean>;
  /** Leave out for something that has not been saved yet. */
  onDelete?: () => Promise<boolean>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<'delete' | 'discard' | null>(null);
  const close = () => (dirty ? setConfirming('discard') : onClose());

  async function run(change: () => Promise<boolean>) {
    if (busy) return;
    setBusy(true);
    const done = await change();
    setBusy(false);
    if (done) onClose();
  }

  return (
    <Dialog label={title} variant="right" onClose={close}>
      <form
        className="flex h-full flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          void run(onSave);
        }}
      >
        <header className="flex h-14 shrink-0 items-center gap-3 px-5">
          <h2 className="display-font min-w-0 truncate text-lg">{title}</h2>
          <button type="button" onClick={close} className="btn btn-ghost btn-icon -mr-2 ml-auto" aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-6 pt-1">{children}</div>
        {confirming ? (
          <div className="shrink-0 p-4">
            {confirming === 'delete' ? (
              <Confirm danger message={`Delete this ${noun}? This cannot be undone.`} action={`Delete ${noun}`} onCancel={() => setConfirming(null)} onConfirm={() => void run(onDelete!)} />
            ) : (
              <Confirm danger message="Close without saving your changes?" action="Discard changes" onCancel={() => setConfirming(null)} onConfirm={onClose} />
            )}
          </div>
        ) : (
          <footer className="flex shrink-0 items-center gap-2 bg-bg-inset/60 px-5 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            <button type="submit" disabled={busy} className="btn btn-primary">Save {noun}</button>
            <button type="button" onClick={close} className="btn btn-ghost">Cancel</button>
            <span className="ml-auto min-w-0"><SaveIndicator inline /></span>
            {onDelete && <button type="button" onClick={() => setConfirming('delete')} className="btn btn-danger">Delete</button>}
          </footer>
        )}
      </form>
    </Dialog>
  );
}
