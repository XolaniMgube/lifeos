'use client';

// Today's emails against the weekday target, and the follow-ups that are due.

import Link from 'next/link';
import { useWorkspaceHref } from '@/hooks/useWorkspaces';
import { formatDay, localDate } from '@/lib/dates';
import { countOn, groupOf, targetOn, weekCounts } from '@/lib/leads';
import type { Workspace } from '@/lib/workspaces';
import { useStore } from '@/store/useStore';

export function OutreachCard({ workspace, full = false }: { workspace: Workspace; full?: boolean }) {
  const href = useWorkspaceHref()(workspace, '/leads');
  const outreach = useStore((s) => s.directory.outreach).filter((o) => o.workspaceId === workspace.id);
  const leads = useStore((s) => s.directory.leads).filter((l) => l.workspaceId === workspace.id);
  const today = localDate();
  const sent = countOn(outreach, today);
  const target = targetOn(today, workspace.outreachTarget);
  const due = leads.filter((l) => groupOf(l, today) === 'follow-up').length;

  if (!full && !(workspace.hasClients && (workspace.outreachTarget || leads.length))) return null;

  const left = target ? target - sent.total : 0;
  const state = !workspace.outreachTarget
    ? 'No daily target set'
    : !target
      ? 'No target at the weekend'
      : left > 0
        ? `${left} to go`
        : 'Target reached';

  return (
    <section aria-label="Emails today" className={`card p-4 ${full ? 'mb-5 grid gap-x-8 gap-y-4 sm:grid-cols-2 sm:items-center' : ''}`}>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="section-title">Emails today</h2>
          {!full && <Link href={href} className="text-xs font-medium text-ink-tertiary hover:text-ink-primary">Leads</Link>}
        </div>
        <p className="mt-1.5 flex items-baseline justify-between gap-3">
          <span>
            <span className="display-font text-[1.75rem] leading-8 tabular-nums">{sent.total}</span>
            {target && <span className="text-sm text-ink-tertiary"> of {target}</span>}
          </span>
          <span className="text-xs text-ink-tertiary">{state}</span>
        </p>
        {target && (
          <div
            role="progressbar"
            aria-label="Emails sent today"
            aria-valuemin={0}
            aria-valuemax={target}
            aria-valuenow={Math.min(sent.total, target)}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-accent/15"
          >
            <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${Math.min(1, sent.total / target) * 100}%` }} />
          </div>
        )}
        <p className="mt-2.5 text-xs text-ink-tertiary">
          {[
            sent.total > 0 && `${sent.first} new, ${sent.followUps} follow-up${sent.followUps === 1 ? '' : 's'}`,
            due > 0 ? `${due} follow-up${due === 1 ? '' : 's'} due` : 'No follow-ups due',
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
      {full && (
        <ul aria-label="Emails this week" className="grid grid-cols-5 gap-1.5">
          {weekCounts(outreach, today).map((d) => (
            <li
              key={d.date}
              aria-current={d.date === today ? 'date' : undefined}
              className={`rounded-control px-1 py-2 text-center ${d.date === today ? 'bg-accent/10' : 'bg-bg-inset/60'}`}
            >
              <span className="block text-xs text-ink-tertiary">{formatDay(d.date, { weekday: 'short' })}</span>
              <span className={`mt-0.5 block text-sm font-semibold tabular-nums ${d.date > today || !d.total ? 'text-ink-tertiary' : ''}`}>
                {d.date > today ? '–' : d.total}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
