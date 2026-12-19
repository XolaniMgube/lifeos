'use client';

// Add many leads at once, and record that they were emailed, in one go.

import { useId, useMemo, useState } from 'react';
import { TextField } from '@/components/projects/Fields';
import { SaveIndicator } from '@/components/SaveIndicator';
import { Dialog } from '@/components/ui/Dialog';
import { localDate } from '@/lib/dates';
import { parseLeads, PASTE_LIMIT, planPaste } from '@/lib/leadPaste';
import type { Workspace } from '@/lib/workspaces';
import { addLeads } from '@/store/actions';
import { useStore } from '@/store/useStore';

const EXAMPLE = 'Blue Door Cafe, info@bluedoor.co.za, 011 555 0100\nCorner Garage, garage@gmail.com';

const leadsWord = (n: number) => `${n} ${n === 1 ? 'lead' : 'leads'}`;

export function PasteLeads({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const id = useId();
  const all = useStore((s) => s.directory.leads);
  const [text, setText] = useState('');
  const [emailed, setEmailed] = useState(false);
  const [sentOn, setSentOn] = useState(localDate());
  const [busy, setBusy] = useState(false);

  const pasted = useMemo(() => parseLeads(text), [text]);
  const lines = useMemo(
    () => planPaste(pasted.slice(0, PASTE_LIMIT), all.filter((l) => l.workspaceId === workspace.id), emailed),
    [pasted, all, workspace.id, emailed]
  );
  const add = lines.filter((l) => l.outcome === 'add');
  const mark = lines.filter((l) => l.outcome === 'mark');
  const action = !add.length
    ? mark.length ? `Mark ${leadsWord(mark.length)} as emailed` : 'Add leads'
    : mark.length ? `Add ${add.length}, mark ${mark.length}` : `Add ${leadsWord(add.length)}`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !(add.length + mark.length)) return;
    setBusy(true);
    const saved = await addLeads(workspace.id, add.map((l) => l.fields), mark.map((l) => l.existing!), emailed ? sentOn : undefined);
    setBusy(false);
    if (saved) onClose();
  }

  return (
    // Once something is typed, only Cancel closes it: a stray click must not lose the list.
    <Dialog label="Paste a list of leads" onClose={() => !text.trim() && onClose()}>
      <form onSubmit={submit} className="space-y-4 p-5">
        <div>
          <h2 className="display-font text-xl">Paste a list of leads</h2>
          <p className="mt-1 text-ui text-ink-tertiary">One business per line, or copy rows from a spreadsheet or a table. Names, emails, phone numbers and websites are recognised.</p>
        </div>
        <div>
          <label htmlFor={id} className="label">Your list</label>
          <textarea id={id} autoFocus rows={6} placeholder={EXAMPLE} value={text} onChange={(e) => setText(e.target.value)} className="field" />
        </div>
        <div className="flex min-h-[3.75rem] flex-wrap items-end justify-between gap-3">
          <label className="flex min-h-9 cursor-pointer items-center gap-3 text-sm font-medium">
            <input type="checkbox" checked={emailed} onChange={(e) => setEmailed(e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
            I already emailed these
          </label>
          {emailed && (
            <div className="w-44">
              <TextField label="Sent on" type="date" required max={localDate()} value={sentOn} onChange={(next) => setSentOn(next ?? localDate())} />
            </div>
          )}
        </div>
        {lines.length > 0 && (
          <ul aria-label="What will be saved" className="max-h-44 sm:max-h-60 divide-y divide-line/60 overflow-y-auto rounded-control border border-line/60">
            {lines.map((line, i) => (
              <li key={i} className={`px-3 py-2 ${line.outcome === 'skip' ? 'opacity-70' : ''}`}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-ui font-medium">{line.existing?.name ?? line.fields.name}</span>
                  <span className="shrink-0 text-xs text-ink-tertiary">
                    {line.outcome === 'skip' ? `Skipped: ${line.reason!.toLowerCase()}` : line.reason ?? (line.guessed ? 'Name guessed' : 'New')}
                  </span>
                </span>
                <span className="block truncate text-xs text-ink-tertiary">
                  {[line.fields.email ?? line.existing?.email ?? 'No email address', line.fields.phone, line.fields.website, line.fields.industry, line.fields.location].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
        {pasted.length > PASTE_LIMIT && <p className="text-ui text-warn">Only the first {PASTE_LIMIT} are used. Paste the rest afterwards.</p>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="mr-auto"><SaveIndicator inline /></span>
          <button type="button" onClick={onClose} className="btn btn-ghost">Cancel</button>
          <button type="submit" disabled={busy || !(add.length + mark.length)} className="btn btn-primary">{action}</button>
        </div>
      </form>
    </Dialog>
  );
}
