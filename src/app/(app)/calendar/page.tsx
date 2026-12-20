'use client';

import { useMemo, useState } from 'react';
import { MonthGrid } from '@/components/calendar/MonthGrid';
import { Schedule } from '@/components/calendar/Schedule';
import { InlineAdd } from '@/components/tasks/InlineAdd';
import { TaskList } from '@/components/tasks/TaskRow';
import { TaskSection } from '@/components/tasks/TaskSection';
import { Icon } from '@/components/ui/Icon';
import { Page, PageHeader } from '@/components/ui/Page';
import { WorkspaceFilter } from '@/components/workspace/WorkspaceFilter';
import { useToday } from '@/hooks/useToday';
import { useMyEvents, useWorkspaces, useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { dayLoad, eventsOn, FULL_DAY, shiftMonth } from '@/lib/calendar';
import { formatDay } from '@/lib/dates';
import { compareTasks, formatMinutes, isMine } from '@/lib/tasks';
import { useStore } from '@/store/useStore';

export default function CalendarPage() {
  const today = useToday();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<string | null>(null);
  const all = useStore((s) => s.tasks.tasks);
  const userId = useStore((s) => s.userId);
  const workspaces = useWorkspaces();
  const writable = useWritableWorkspaces();
  const events = useMyEvents(filter);

  const tasks = useMemo(() => {
    const shown = new Set(workspaces.filter((w) => !filter || w.id === filter).map((w) => w.id));
    return all.filter((t) => t.status === 'open' && shown.has(t.workspaceId) && isMine(t, userId)).sort(compareTasks);
  }, [all, workspaces, filter, userId]);

  const due = tasks.filter((t) => t.dueDate === selected);
  const overdue = tasks.filter((t) => t.dueDate && t.dueDate < today);
  const undated = tasks.filter((t) => !t.dueDate);
  const load = dayLoad(selected, due, events);
  const addTo = writable.find((w) => w.id === filter) ?? writable[0];
  const dayName = formatDay(selected, { weekday: 'short', day: 'numeric', month: 'short' });

  function show(date: string) {
    setSelected(date);
    setMonth(date.slice(0, 7));
  }
  const step = (by: number) => {
    const next = shiftMonth(month, by);
    show(today.startsWith(next) ? today : `${next}-01`);
  };

  return (
    <Page wide>
      <PageHeader title="Calendar" subtitle="Meetings, blocked time and what is due" actions={<WorkspaceFilter value={filter} onChange={setFilter} />} />
      <div className="mb-3 flex items-center gap-1">
        <h2 aria-live="polite" className="display-font min-w-0 flex-1 text-lg">{formatDay(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
        <button onClick={() => step(-1)} aria-label="Previous month" className="btn btn-ghost btn-icon"><Icon name="chevron" className="rotate-90" /></button>
        <button onClick={() => show(today)} className="btn btn-quiet">Today</button>
        <button onClick={() => step(1)} aria-label="Next month" className="btn btn-ghost btn-icon"><Icon name="chevron" className="-rotate-90" /></button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* Stays in view while tasks are dragged from a long list. */}
        <div className="xl:sticky xl:top-24">
          <MonthGrid month={month} selected={selected} onSelect={show} tasks={tasks} events={events} />
        </div>

        <aside className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)]">
          <Schedule title={selected === today ? 'Today' : formatDay(selected)} date={selected} events={eventsOn(events, selected)}>
            <div className="border-t border-line/60">
              {due.length > 0 ? (
                <TaskList tasks={due} showWorkspace compact label={`Due ${dayName}`} />
              ) : (
                <p className="px-4 py-3 text-ui text-ink-tertiary">No tasks are due.</p>
              )}
            </div>
            {load > 0 && (
              <p className={`border-t border-line/60 px-4 py-2.5 text-xs ${load > FULL_DAY ? 'font-medium text-warn' : 'text-ink-tertiary'}`}>
                About {formatMinutes(load)} in all{load > FULL_DAY && '. That is a lot for one day.'}
              </p>
            )}
            {addTo && (
              <div className="border-t border-line/60">
                <InlineAdd key={`${addTo.id} ${selected}`} defaults={{ workspaceId: addTo.id, dueDate: selected }} placeholder={`Add a task for ${dayName}`} />
              </div>
            )}
          </Schedule>
          <div className="space-y-5">
            <TaskSection title="Overdue" tasks={overdue} showWorkspace compact limit={200} />
            <TaskSection title="No date yet" tasks={undated} showWorkspace compact limit={200} action={<span className="hidden text-2xs text-ink-tertiary [@media(hover:hover)]:inline">Drag onto a day</span>} />
          </div>
        </aside>
      </div>
    </Page>
  );
}
