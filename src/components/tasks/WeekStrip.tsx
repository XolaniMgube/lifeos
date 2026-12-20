'use client';

import { useState } from 'react';
import { wsStyle } from '@/components/workspace/WorkspaceMark';
import { formatDay } from '@/lib/dates';
import { dayLoad, eventsOn, type CalendarEvent } from '@/lib/calendar';
import { formatMinutes, type weekAhead } from '@/lib/tasks';
import { quickEdit } from '@/store/actions';
import { useStore } from '@/store/useStore';
import { useUi } from '@/store/useUi';

/** The next seven days. Choose one to see its work, or drop a task on it. */
export function WeekStrip({
  week,
  events,
  selected,
  onSelect,
}: {
  week: ReturnType<typeof weekAhead>;
  events: CalendarEvent[];
  selected: string;
  onSelect: (date: string) => void;
}) {
  const draggingId = useUi((s) => s.draggingTaskId);
  const dragged = useStore((s) => (draggingId ? s.tasks.tasks.find((t) => t.id === draggingId) : undefined));
  const [over, setOver] = useState<string | null>(null);

  return (
    <div role="group" aria-label="Next seven days" className="card mb-5 grid grid-cols-7 gap-1 p-1.5">
      {week.map(({ date, tasks }, index) => {
        const isSelected = date === selected;
        const minutes = dayLoad(date, tasks, events);
        const booked = eventsOn(events, date).length;
        const isTarget = dragged && over === date;
        return (
          <button
            key={date}
            aria-pressed={isSelected}
            aria-label={`${index ? formatDay(date) : 'Today'}, ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}${booked ? `, ${booked} in the calendar` : ''}${minutes ? `, about ${formatMinutes(minutes)}` : ''}`}
            onClick={() => onSelect(date)}
            onDragOver={(event) => {
              if (!dragged) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setOver(date);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(null);
              if (dragged && dragged.dueDate !== date) {
                quickEdit(dragged, { dueDate: date }, `Moved to ${index ? formatDay(date, { weekday: 'long' }) : 'today'}`);
              }
            }}
            className={`flex min-w-0 flex-col items-center gap-0.5 rounded-control px-1 py-2 transition-colors duration-150 sm:items-start sm:px-3 ${
              isTarget
                ? 'bg-accent/20 text-accent ring-2 ring-inset ring-accent'
                : isSelected
                  ? 'bg-accent text-bg-raised'
                  : `text-ink-secondary hover:bg-bg-inset ${dragged ? 'ring-1 ring-inset ring-line' : ''}`
            }`}
          >
            <span className="text-2xs font-medium">
              {index ? formatDay(date, { weekday: 'short' }) : 'Today'}
            </span>
            <span className="text-lg font-semibold leading-6">{Number(date.slice(8))}</span>
            <span className="flex h-2 items-center gap-1 sm:h-4" aria-hidden="true">
              {tasks.slice(0, 4).map((task) => (
                <Dot key={task.id} workspaceId={task.workspaceId} plain={isSelected} />
              ))}
              {tasks.length > 0 && <span className="ml-0.5 hidden text-2xs tabular-nums sm:inline">{tasks.length}</span>}
              {minutes > 0 && <span className="hidden whitespace-nowrap text-2xs tabular-nums xl:inline">{tasks.length > 0 && '· '}{formatMinutes(minutes)}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Dot({ workspaceId, plain }: { workspaceId: string; plain: boolean }) {
  const workspace = useStore((s) => s.directory.workspaces.find((w) => w.id === workspaceId));
  return <span style={workspace && !plain ? wsStyle(workspace) : undefined} className={`h-1.5 w-1.5 rounded-full ${plain ? 'bg-bg-raised/80' : 'ws-dot'}`} />;
}
