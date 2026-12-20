'use client';

import { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Empty } from '@/components/ui/Page';
import { groupTasks, inView, PRIORITIES, PRIORITY_LABEL, type TaskView } from '@/lib/tasks';
import type { Task } from '@/store/useStore';
import { TaskList } from './TaskRow';
import { TimeNeeded } from './TimeNeeded';

/** Reads a view from a link such as ?view=completed. */
export const parseView = (value: string | null): TaskView => VIEWS.find((v) => v.key === value)?.key ?? 'open';

const VIEWS: { key: TaskView; label: string; empty: string }[] = [
  { key: 'open', label: 'Open', empty: 'No open tasks.' },
  { key: 'today', label: 'Today', empty: 'Nothing is due today.' },
  { key: 'upcoming', label: 'Upcoming', empty: 'Nothing is scheduled ahead.' },
  { key: 'completed', label: 'Completed', empty: 'Completed tasks will appear here.' },
];

export type TaskFilter = {
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
  matches: (task: Task, value: string) => boolean;
  initial?: string;
};

/** The task list used everywhere: views, search, filters and grouping. */
export function TaskBrowser({
  tasks,
  filters,
  showWorkspace,
  add,
  initialView = 'open',
}: {
  tasks: Task[];
  filters: TaskFilter[];
  showWorkspace?: boolean;
  add?: React.ReactNode;
  initialView?: TaskView;
}) {
  const [view, setView] = useState<TaskView>(initialView);
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState('');
  const [chosen, setChosen] = useState<Record<string, string>>(() =>
    Object.fromEntries(filters.filter((f) => f.initial).map((f) => [f.label, f.initial!]))
  );
  const q = query.trim().toLowerCase();
  const isFiltered = Boolean(q || priority || Object.values(chosen).some(Boolean));

  const matching = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (!q || `${t.title} ${t.notes ?? ''}`.toLowerCase().includes(q)) &&
          (!priority || t.priority === priority) &&
          filters.every((f) => !chosen[f.label] || f.matches(t, chosen[f.label]))
      ),
    [tasks, q, priority, filters, chosen]
  );
  const groups = groupTasks(matching, view);

  return (
    <>
      <div role="group" aria-label="View" className="segmented mb-3">
        {VIEWS.map((v) => (
          <button key={v.key} aria-pressed={view === v.key} onClick={() => setView(v.key)}>
            {v.label}
            <span className="text-xs font-normal tabular-nums">{matching.filter((t) => inView(t, v.key)).length}</span>
          </button>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <label className="relative basis-full sm:min-w-[12rem] sm:flex-1 sm:basis-0">
          <span className="sr-only">Search these tasks</span>
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
          <input type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="field !pl-9" />
        </label>
        {filters
          .filter((f) => f.options.length > 1)
          .map((f) => (
            <select
              key={f.label}
              aria-label={f.label}
              value={chosen[f.label] ?? ''}
              onChange={(e) => setChosen({ ...chosen, [f.label]: e.target.value })}
              className="field !w-auto !min-w-[7rem] flex-1 sm:max-w-[11rem] sm:flex-none"
            >
              <option value="">{f.allLabel}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          ))}
        <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="field !w-auto !min-w-[7rem] flex-1 sm:flex-none">
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
          ))}
        </select>
      </div>

      {add && <div className="card mb-5 overflow-hidden">{add}</div>}

      {groups.length === 0 ? (
        <div className="card">
          <Empty title={isFiltered ? 'No tasks match these filters.' : VIEWS.find((v) => v.key === view)!.empty}>
            {isFiltered && (
              <button
                onClick={() => {
                  setQuery('');
                  setPriority('');
                  setChosen({});
                }}
                className="btn btn-quiet"
              >
                Clear filters
              </button>
            )}
          </Empty>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="section-title mb-2 flex items-baseline gap-2 px-1">
                {group.label}
                <span className="count">{group.tasks.length}</span>
                {view !== 'completed' && <TimeNeeded tasks={group.tasks} />}
              </h2>
              <div className="card overflow-hidden">
                <TaskList tasks={group.tasks} showWorkspace={showWorkspace} label={group.label} />
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
