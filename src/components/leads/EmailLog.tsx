'use client';

// A manual record of the emails sent to a lead. The app itself sends nothing.

import { useState } from 'react';
import { TextField } from '@/components/projects/Fields';
import { formatDay, localDate } from '@/lib/dates';
import type { Lead, Outreach } from '@/lib/leads';
import { editLead, logEmail, removeEmail } from '@/store/actions';

export function EmailLog({ lead, history, canEdit }: { lead: Lead; history: Outreach[]; canEdit: boolean }) {
  const [subject, setSubject] = useState('');
  const [sentOn, setSentOn] = useState(localDate());
  const [busy, setBusy] = useState(false);
  const already = history.some((o) => o.sentOn === sentOn);

  async function remove(entry: Outreach) {
    // Without its only email, the lead still has to be written to.
    const untouched = lead.stage === 'emailed' && history.length === 1;
    if ((await removeEmail(entry)) && untouched) editLead(lead.id, { stage: 'new', nextFollowUp: undefined });
  }

  return (
    <section className="card overflow-hidden">
      <div className="space-y-4 p-4">
        <h2 className="section-title">Emails sent</h2>
        {lead.optedOutOn ? (
          <p className="text-sm text-ink-secondary">They asked not to be contacted on {formatDay(lead.optedOutOn, { day: 'numeric', month: 'long', year: 'numeric' })}. Emails to them are blocked.</p>
        ) : (
          canEdit && (
            <>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
                <TextField label="Subject (optional)" value={subject} onChange={(next) => setSubject(next ?? '')} />
                <TextField label="Sent on" type="date" max={localDate()} value={sentOn} onChange={(next) => setSentOn(next ?? localDate())} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={busy || already || sentOn > localDate()}
                  onClick={async () => {
                    setBusy(true);
                    if (await logEmail(lead, subject, sentOn)) setSubject('');
                    setBusy(false);
                  }}
                  className="btn btn-primary"
                >
                  Mark as sent
                </button>
                {already && <span className="text-xs text-ink-tertiary">Already counted for this day</span>}
              </div>
            </>
          )
        )}
      </div>
      {history.length > 0 && (
        <ul aria-label="Emails sent" className="divide-y divide-line/60 border-t border-line/60">
          {history.map((o) => (
            <li key={o.id} className="flex min-h-11 items-center gap-3 px-4 py-1.5 text-ui">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ink-primary">{o.subject ?? 'Email'}</span>
                <span className="block text-xs text-ink-tertiary">
                  {o.kind === 'first' ? 'First email' : 'Follow-up'}, {formatDay(o.sentOn, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </span>
              {canEdit && (
                <button onClick={() => void remove(o)} aria-label={`Remove email of ${formatDay(o.sentOn)}`} className="btn btn-ghost">Remove</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
