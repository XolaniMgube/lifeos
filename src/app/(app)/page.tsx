'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { OutreachCard } from '@/components/leads/OutreachCard';
import { CompleteButton } from '@/components/tasks/CompleteButton';
import { InlineAdd } from '@/components/tasks/InlineAdd';
import { TaskList, taskMotion } from '@/components/tasks/TaskRow';
import { TaskSection } from '@/components/tasks/TaskSection';
import { WeekStrip } from '@/components/tasks/WeekStrip';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { WorkspaceLabel } from '@/components/workspace/WorkspaceMark';
import { useWorkspaces, useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { animate } from '@/lib/animate';
import { formatDay, formatDue, localDate } from '@/lib/dates';
import { compareTasks, isMine, summarize, weekAhead } from '@/lib/tasks';
import { useStore, type Task } from '@/store/useStore';
import { useUi } from '@/store/useUi';

export default function MyDayPage() {
  const all = useStore((s) => s.tasks.tasks);
  const userId = useStore((s) => s.userId);
  const name = useStore((s) => s.directory.profiles.find((p) => p.id === userId)?.displayName);
  const workspaces = useWorkspaces();
  const writable = useWritableWorkspaces();
  const [filter, setFilter] = useState<string | null>(null);
  const today = localDate();
  const [chosen, setChosen] = useState(today);
  // A page left open overnight falls back to the new today.
  const selected = chosen < today ? today : chosen;

  const { day, week } = useMemo(() => {
    const visible = new Set(workspaces.filter((w) => !filter || w.id === filter).map((w) => w.id));
    const day = summarize(all.filter((t) => visible.has(t.workspaceId) && isMine(t, userId)), today);
    return { day, week: weekAhead(day.open, today) };
  }, [all, workspaces, filter, userId, today]);

  // Due work first, then important undated work. Never invents urgency.
  const isToday = selected === today;
  const due = isToday ? [...day.overdue, ...day.dueToday].sort(compareTasks) : week.find((d) => d.date === selected)?.tasks ?? [];
  const current: Task | undefined = isToday ? due[0] ?? day.undatedHigh[0] : undefined;
  const list = due.filter((t) => t !== current);
  const unplanned = day.undatedHigh.filter((t) => t !== current);
  const dueCount = day.overdue.length + day.dueToday.length;
  const addTo = writable.find((w) => w.id === filter) ?? writable[0];
  const dayName = isToday ? 'today' : formatDay(selected, { weekday: 'long' });

  return (
    <Page wide>
      <PageHeader
        title={`${greeting(new Date())}${name ? `, ${name}` : ''}`}
        subtitle={formatDay(today)}
        actions={
          workspaces.length > 1 && (
            <div role="group" aria-label="Show workspaces" className="segmented">
              <button aria-pressed={!filter} onClick={() => animate(() => setFilter(null))}>All</button>
              {workspaces.map((w) => (
                <button key={w.id} aria-pressed={filter === w.id} onClick={() => animate(() => setFilter(w.id))}>
                  <WorkspaceLabel workspace={w} />
                </button>
              ))}
            </div>
          )
        }
      />

      <WeekStrip week={week} selected={selected} onSelect={(date) => animate(() => setChosen(date))} />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          {isToday &&
            (current ? (
              <NowCard task={current} />
            ) : (
              <div className="card">
                <Empty title={day.doneToday.length ? 'Everything due today is done.' : 'Nothing is due today.'}>
                  {day.open.length > 0 ? (
                    <Link href="/tasks" className="btn btn-quiet">
                      Choose from {day.open.length} open {day.open.length === 1 ? 'task' : 'tasks'}
                    </Link>
                  ) : (
                    'Add the one thing that matters most.'
                  )}
                </Empty>
              </div>
            ))}

          <section className="card overflow-hidden">
            <h2 className="section-title px-4 pb-2.5 pt-3.5">
              {isToday ? 'After that' : formatDay(selected)}
              {list.length > 0 && <span className="count ml-2">{list.length}</span>}
            </h2>
            <div className="border-t border-line/60">
              {list.length > 0 ? (
                <TaskList tasks={list} showWorkspace label={isToday ? 'Due today' : `Due ${dayName}`} />
              ) : (
                <p className="px-4 py-3 text-ui text-ink-tertiary">{isToday ? 'Nothing else is due today.' : 'Nothing is planned for this day.'}</p>
              )}
            </div>
            {addTo && (
              <div className="border-t border-line/60">
                <InlineAdd
                  key={`${addTo.id} ${selected}`}
                  defaults={{ workspaceId: addTo.id, dueDate: selected }}
                  placeholder={`Add to ${dayName} in ${addTo.name}`}
                />
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <Progress done={day.doneToday.length} due={dueCount} overdue={day.overdue.length} />
          {workspaces.filter((w) => !filter || w.id === filter).map((w) => <OutreachCard key={w.id} workspace={w} />)}
          <TaskSection title="Important, no date yet" tasks={unplanned} showWorkspace compact limit={5} />
          <TaskSection title="Done today" tasks={day.doneToday} showWorkspace compact limit={5} />
        </aside>
      </div>
    </Page>
  );
}

const RING = 2 * Math.PI * 26;

function Progress({ done, due, overdue }: { done: number; due: number; overdue: number }) {
  const total = done + due;
  return (
    <section className="card flex items-center gap-4 p-4" aria-label="Today's progress">
      <div
        role="progressbar"
        aria-label="Today's tasks done"
        aria-valuemin={0}
        aria-valuemax={total || 1}
        aria-valuenow={done}
        className="relative grid h-16 w-16 shrink-0 place-items-center"
      >
        <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="32" cy="32" r="26" fill="none" strokeWidth="6" className="stroke-accent/15" />
          {done > 0 && (
            <circle
              cx="32" cy="32" r="26" fill="none" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - done / total)}
              className="stroke-accent transition-[stroke-dashoffset] duration-500 ease-out"
            />
          )}
        </svg>
        <span className="text-sm font-semibold">{done}</span>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{total ? `${done} of ${total} done` : 'Nothing planned'}</p>
        {overdue > 0 ? (
          <p className="mt-0.5 text-xs text-danger">{overdue} overdue. Finish, move or drop {overdue === 1 ? 'it' : 'them'}.</p>
        ) : (
          <p className="mt-0.5 text-xs text-ink-tertiary">{due > 0 ? `${due} left for today` : total ? 'Clear for today' : 'Add something, or enjoy the quiet'}</p>
        )}
      </div>
    </section>
  );
}

/** Answers "what should I be doing right now?" */
function NowCard({ task }: { task: Task }) {
  const openTask = useUi((s) => s.openTask);
  const workspace = useStore((s) => s.directory.workspaces.find((w) => w.id === task.workspaceId));
  const area = useStore((s) => s.directory.areas.find((a) => a.id === task.areaId));
  const due = task.dueDate ? formatDue(task.dueDate) : null;

  return (
    <section aria-label="Start here" className="card bg-bg-raised p-4 sm:p-5" style={taskMotion(task.id)}>
      <p className="text-xs font-semibold text-accent">Start here</p>
      <div className="mt-1 flex items-start gap-1">
        <span className="-ml-3"><CompleteButton task={task} /></span>
        <div className="min-w-0 flex-1 pt-2">
          <h2 className="display-font text-xl leading-7">{task.title}</h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-tertiary">
            {workspace && <WorkspaceLabel workspace={workspace} />}
            {area && <span>{area.name}</span>}
            {due && <span className={due.overdue ? 'font-medium text-danger' : ''}>{due.overdue ? due.label : `Due ${due.label.toLowerCase()}`}</span>}
            {task.priority === 'high' && (
              <span className="flex items-center gap-1 font-medium text-warn">
                <Icon name="flag" size={14} />
                High priority
              </span>
            )}
          </p>
          {task.notes && <p className="mt-3 line-clamp-3 max-w-[65ch] whitespace-pre-line text-sm text-ink-secondary">{task.notes}</p>}
          <button onClick={() => openTask(task.id)} className="btn btn-quiet mt-4">Open task</button>
        </div>
      </div>
    </section>
  );
}

function greeting(date: Date) {
  const hour = date.getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}
