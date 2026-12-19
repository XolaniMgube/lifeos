'use client';

import { useState } from 'react';
import { formatDay } from '@/lib/dates';

/** Tasks completed per day: one column per day, details on hover. */
export function CompletedChart({ days }: { days: { date: string; count: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const shown = active === null ? null : days[active];
  const short = (date: string) => formatDay(date, { day: 'numeric', month: 'short' });

  return (
    <section className="card p-4">
      <h2 className="section-title">Completed</h2>
      <p className="mt-0.5 text-xs text-ink-tertiary">
        {shown ? `${shown.count} on ${formatDay(shown.date, { weekday: 'short', day: 'numeric', month: 'short' })}` : `${total} in the last ${days.length} days`}
      </p>
      {total > 0 && (
        <div aria-hidden="true">
          <div className="mt-3 flex h-24 border-b border-line" onMouseLeave={() => setActive(null)}>
            {days.map((day, index) => (
              <div key={day.date} onMouseEnter={() => setActive(index)} className="flex h-full flex-1 items-end justify-center px-px">
                <span
                  style={{ height: `${(day.count / max) * 100}%` }}
                  className={`block w-full max-w-[14px] rounded-t transition-colors duration-150 ${active === index ? 'bg-accent-dim' : active === null ? 'bg-accent' : 'bg-accent/50'}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-2xs tabular-nums text-ink-tertiary">
            <span>{short(days[0].date)}</span>
            <span>Today</span>
          </div>
        </div>
      )}
      <table className="sr-only">
        <caption>Tasks completed per day</caption>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <th scope="row">{formatDay(day.date)}</th>
              <td>{day.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
