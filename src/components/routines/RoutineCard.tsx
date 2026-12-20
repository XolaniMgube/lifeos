'use client';

import { Icon } from '@/components/ui/Icon';
import { formatDay } from '@/lib/dates';
import { DAY_NAMES, isPlannedOn, lastFourWeeks, PART_LABEL, scheduleLabel, weekCount, type Routine } from '@/lib/routines';
import { toggleRoutine } from '@/store/actions';
import { useStore } from '@/store/useStore';

/** Four weeks of one routine. Any day up to today can be ticked, also afterwards. */
export function RoutineCard({ routine, today, onEdit }: { routine: Routine; today: string; onEdit: () => void }) {
  const checks = useStore((s) => s.directory.routineChecks);
  const done = new Set(checks.filter((c) => c.routineId === routine.id).map((c) => c.doneOn));
  const week = weekCount(routine, checks, today);

  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{routine.name}</h3>
          <p className="text-xs text-ink-tertiary">{scheduleLabel(routine)}, {PART_LABEL[routine.part].toLowerCase()}</p>
        </div>
        <button onClick={onEdit} aria-label={`Edit ${routine.name}`} className="btn btn-ghost -mr-2 -mt-1 !h-8 !px-2.5">Edit</button>
      </div>
      <div role="group" aria-label={`${routine.name}, the last four weeks`} className="mt-3 grid grid-cols-7 gap-1">
        {DAY_NAMES.map((name) => <span key={name} aria-hidden="true" className="text-center text-2xs text-ink-tertiary">{name[0]}</span>)}
        {lastFourWeeks(today).map((date) => {
          const ticked = done.has(date);
          return (
            <button
              key={date}
              aria-pressed={ticked}
              aria-label={formatDay(date)}
              title={formatDay(date)}
              disabled={date > today}
              onClick={() => toggleRoutine(routine.id, date)}
              className={`grid h-9 place-items-center rounded-[8px] border text-2xs tabular-nums transition-colors duration-150 md:h-7 ${
                ticked
                  ? 'border-accent bg-accent text-bg-raised'
                  : date > today
                    ? 'border-transparent text-ink-tertiary opacity-60'
                    : `${date === today ? 'border-accent' : 'border-transparent'} ${isPlannedOn(routine, date) ? 'bg-bg-inset' : ''} text-ink-tertiary hover:border-accent`
              }`}
            >
              {ticked ? <Icon name="check" size={13} /> : Number(date.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-ink-tertiary">{week.done} of {week.target} this week</p>
    </li>
  );
}
