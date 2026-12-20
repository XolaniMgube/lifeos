'use client';

import { useState } from 'react';
import { wsStyle } from '@/components/workspace/WorkspaceMark';
import { dayLoad, eventsOn, FULL_DAY, monthDays, type CalendarEvent } from '@/lib/calendar';
import { formatDay, localDate } from '@/lib/dates';
import { compareTasks, formatMinutes } from '@/lib/tasks';
import { moveEvent, quickEdit } from '@/store/actions';
import { useStore, type Task } from '@/store/useStore';
import { useUi } from '@/store/useUi';

const SHOWN = 3;

/** A month of meetings, blocked time and due tasks. Drop a task or event on a day to move it. */
export function MonthGrid({
  month,
  selected,
  onSelect,
  tasks,
  events,
}: {
  month: string;
  selected: string;
  onSelect: (date: string) => void;
  tasks: Task[];
  events: CalendarEvent[];
}) {
  const draggingId = useUi((s) => s.draggingTaskId);
  const setDraggingTask = useUi((s) => s.setDraggingTask);
  const openTask = useUi((s) => s.openTask);
  const setOpenEvent = useUi((s) => s.setOpenEvent);
  const [draggedEvent, setDraggedEvent] = useState<CalendarEvent | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const draggedTask = draggingId ? tasks.find((t) => t.id === draggingId) : undefined;
  const dragging = Boolean(draggedTask || draggedEvent);
  const today = localDate();
  const days = monthDays(month);

  function drop(date: string) {
    setOver(null);
    const message = `Moved to ${formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' })}`;
    if (draggedEvent && draggedEvent.date !== date) void moveEvent(draggedEvent, date, message);
    if (draggedTask && draggedTask.dueDate !== date) quickEdit(draggedTask, { dueDate: date }, message);
    setDraggedEvent(null);
  }

  return (
    <section aria-label={formatDay(`${month}-01`, { month: 'long', year: 'numeric' })} className="card overflow-hidden">
      <div aria-hidden="true" className="grid grid-cols-7 border-b border-line/60">
        {days.slice(0, 7).map((date) => (
          <span key={date} className="px-2 py-2 text-center text-2xs font-medium text-ink-tertiary sm:text-left">{formatDay(date, { weekday: 'short' })}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px bg-line/60">
        {days.map((date) => {
          const dayTasks = tasks.filter((t) => t.dueDate === date).sort(compareTasks);
          const dayEvents = eventsOn(events, date);
          const load = dayLoad(date, dayTasks, events);
          const total = dayTasks.length + dayEvents.length;
          // One line is needed to say how many more there are.
          const room = total > SHOWN ? SHOWN - 1 : SHOWN;
          const shownEvents = dayEvents.slice(0, room);
          const shownTasks = dayTasks.slice(0, room - shownEvents.length);
          const isSelected = date === selected;
          const inMonth = date.startsWith(month);
          return (
            <div
              key={date}
              data-date={date}
              onDragOver={(event) => {
                if (!dragging) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setOver(date);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
              }}
              onDrop={(event) => {
                event.preventDefault();
                drop(date);
              }}
              className={`relative min-w-0 p-1 transition-colors duration-150 md:min-h-[6.75rem] md:p-1.5 ${
                over === date && dragging ? 'bg-accent/20' : isSelected ? 'bg-pill/60' : inMonth ? 'bg-bg-surface hover:bg-bg-raised' : 'bg-bg-base/70'
              }`}
            >
              {/* Covers the whole square; tasks and events sit above it. */}
              <button
                aria-pressed={isSelected}
                aria-current={date === today ? 'date' : undefined}
                aria-label={[
                  formatDay(date),
                  dayEvents.length > 0 && `${dayEvents.length} in the calendar`,
                  dayTasks.length > 0 && `${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'}`,
                  load > 0 && `about ${formatMinutes(load)}`,
                ].filter(Boolean).join(', ')}
                onClick={() => onSelect(date)}
                className="absolute inset-0 focus-visible:outline-offset-[-2px]"
              />
              <span className="pointer-events-none relative flex flex-col items-center gap-1 pb-1 md:flex-row md:justify-between md:pb-1.5">
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full text-ui tabular-nums md:h-6 md:w-6 md:text-xs ${
                    date === today ? 'bg-accent font-semibold text-bg-raised' : inMonth ? 'font-medium text-ink-primary' : 'text-ink-tertiary'
                  }`}
                >
                  {Number(date.slice(8))}
                </span>
                {load > 0 && (
                  <span className={`hidden whitespace-nowrap text-2xs tabular-nums md:inline ${load > FULL_DAY ? 'font-semibold text-warn' : 'text-ink-tertiary'}`}>{formatMinutes(load)}</span>
                )}
                <span aria-hidden="true" className="flex h-1.5 gap-0.5 md:hidden">
                  {[...dayEvents, ...dayTasks].slice(0, 4).map((item) => <Dot key={item.id} workspaceId={item.workspaceId} square={'startsAt' in item} />)}
                </span>
              </span>
              <span className="hidden space-y-0.5 md:block">
                {shownEvents.map((event) => (
                  <Chip
                    key={event.id}
                    workspaceId={event.workspaceId}
                    label={`${event.startsAt} ${event.title}`}
                    strong
                    onOpen={() => setOpenEvent(event)}
                    onDrag={(on) => setDraggedEvent(on ? event : null)}
                  />
                ))}
                {shownTasks.map((task) => (
                  <Chip
                    key={task.id}
                    workspaceId={task.workspaceId}
                    label={task.title}
                    late={date < today}
                    onOpen={() => openTask(task.id)}
                    onDrag={(on) => setDraggingTask(on ? task.id : null)}
                  />
                ))}
                {total > room && <span className="pointer-events-none relative block px-1 text-2xs text-ink-tertiary">{total - shownEvents.length - shownTasks.length} more</span>}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Chip({ workspaceId, label, strong, late, onOpen, onDrag }: { workspaceId: string; label: string; strong?: boolean; late?: boolean; onOpen: () => void; onDrag: (on: boolean) => void }) {
  const workspace = useStore((s) => s.directory.workspaces.find((w) => w.id === workspaceId));
  return (
    <button
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', label);
        event.dataTransfer.effectAllowed = 'move';
        onDrag(true);
      }}
      onDragEnd={() => onDrag(false)}
      onClick={onOpen}
      title={label}
      style={workspace && wsStyle(workspace)}
      className={`relative flex h-5 w-full items-center gap-1 rounded-[5px] px-1 text-left text-2xs hover:bg-bg-inset ${strong ? 'bg-bg-inset/80 font-medium text-ink-primary' : late ? 'text-danger' : 'text-ink-secondary'}`}
    >
      <span aria-hidden="true" className={`ws-dot shrink-0 ${strong ? 'h-3 w-[3px] rounded-sm' : 'h-1.5 w-1.5 rounded-full'}`} />
      <span className="truncate">{label}</span>
    </button>
  );
}

function Dot({ workspaceId, square }: { workspaceId: string; square: boolean }) {
  const workspace = useStore((s) => s.directory.workspaces.find((w) => w.id === workspaceId));
  return <span style={workspace && wsStyle(workspace)} className={`ws-dot h-1.5 w-1.5 ${square ? 'rounded-[1px]' : 'rounded-full'}`} />;
}
