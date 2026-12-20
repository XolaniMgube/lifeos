'use client';

// One day's meetings and blocked time, in order.

import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { WorkspaceLabel, wsStyle } from '@/components/workspace/WorkspaceMark';
import { KIND_LABEL, lengthOf, timeRange, toTime, type CalendarEvent } from '@/lib/calendar';
import { localDate } from '@/lib/dates';
import { toUrl } from '@/lib/projects';
import { formatMinutes } from '@/lib/tasks';
import { useStore } from '@/store/useStore';
import { useUi } from '@/store/useUi';

const clock = () => {
  const now = new Date();
  return `${localDate(0, now)} ${toTime(now.getHours() * 60 + now.getMinutes())}`;
};

/** The current 'YYYY-MM-DD HH:MM', kept up to date while the page is open. */
function useClock() {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function Schedule({ title, date, events, children }: { title: string; date: string; events: CalendarEvent[]; children?: React.ReactNode }) {
  const now = useClock();
  const setOpenEvent = useUi((s) => s.setOpenEvent);
  const workspaces = useStore((s) => s.directory.workspaces);

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 py-2 pl-4 pr-2.5">
        <h2 className="section-title">{title}</h2>
        <button onClick={() => setOpenEvent({ date })} className="btn btn-ghost !h-8">
          <Icon name="plus" size={15} />
          Add time
        </button>
      </div>
      {events.length === 0 ? (
        <p className="border-t border-line/60 px-4 py-3 text-ui text-ink-tertiary">No meetings or blocked time.</p>
      ) : (
        <ul aria-label="Meetings and blocked time" className="divide-y divide-line/60 border-t border-line/60">
          {events.map((event) => {
            const workspace = workspaces.find((w) => w.id === event.workspaceId);
            const isNow = `${date} ${event.startsAt}` <= now && now < `${date} ${event.endsAt}`;
            const isOver = `${date} ${event.endsAt}` <= now;
            const link = event.place && /^(https?:\/\/|www\.)/i.test(event.place) ? toUrl(event.place) : undefined;
            return (
              <li key={event.id} className={`flex items-center transition-colors duration-150 hover:bg-bg-raised ${isNow ? 'bg-accent/10' : ''}`}>
                <button onClick={() => setOpenEvent(event)} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left">
                  <span className={`w-11 shrink-0 text-xs tabular-nums ${isOver ? 'text-ink-tertiary' : 'text-ink-secondary'}`}>
                    <span className="block font-semibold">{event.startsAt}</span>
                    <span className="block text-ink-tertiary">{event.endsAt}</span>
                  </span>
                  <span style={workspace && wsStyle(workspace)} aria-hidden="true" className={`ws-dot w-1 self-stretch rounded-full ${isOver ? 'opacity-40' : ''}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-medium ${isOver ? 'text-ink-tertiary' : 'text-ink-primary'}`}>
                      {event.title}
                      <span className="sr-only">, {timeRange(event)}</span>
                    </span>
                    <span className="flex min-w-0 items-center gap-2 text-xs text-ink-tertiary">
                      {isNow && <span className="shrink-0 font-semibold text-accent">Now</span>}
                      <span className="shrink-0">{KIND_LABEL[event.kind]}, {formatMinutes(lengthOf(event))}</span>
                      {event.place && !link ? <span className="truncate">{event.place}</span> : workspace && <WorkspaceLabel workspace={workspace} />}
                    </span>
                  </span>
                </button>
                {link && <a href={link} target="_blank" rel="noreferrer" aria-label={`Join ${event.title}`} className="btn btn-quiet mr-3 !h-8">Join</a>}
              </li>
            );
          })}
        </ul>
      )}
      {children}
    </section>
  );
}
