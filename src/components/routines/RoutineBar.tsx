'use client';

import { Fragment } from 'react';
import { Icon } from '@/components/ui/Icon';
import { PART_LABEL, routinesOn, weekCount } from '@/lib/routines';
import { toggleRoutine } from '@/store/actions';
import { useStore } from '@/store/useStore';

/** Today's routines, one tap each. Nothing at all until there is one. */
export function RoutineBar({ today }: { today: string }) {
  const checks = useStore((s) => s.directory.routineChecks);
  const shown = routinesOn(useStore((s) => s.directory.routines), checks, today);
  if (!shown.length) return null;
  const severalParts = new Set(shown.map((r) => r.part)).size > 1;

  return (
    <section aria-label="Routines" className="card mb-5 flex flex-wrap items-center gap-2 px-4 py-3">
      {!severalParts && <h2 className="section-title mr-1.5">Routines</h2>}
      {shown.map((routine, i) => {
        const done = checks.some((c) => c.routineId === routine.id && c.doneOn === today);
        const week = weekCount(routine, checks, today);
        return (
          <Fragment key={routine.id}>
            {severalParts && routine.part !== shown[i - 1]?.part && (
              <h2 className="mr-1 text-xs font-medium text-ink-tertiary sm:[&:not(:first-child)]:ml-3">{PART_LABEL[routine.part]}</h2>
            )}
            <button aria-pressed={done} onClick={() => toggleRoutine(routine.id, today)} className="chip !rounded-full !pl-2.5">
              <span
                aria-hidden="true"
                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] ${done ? 'check-pop border-accent bg-accent text-bg-raised' : 'border-ink-faint text-transparent'}`}
              >
                <Icon name="check" size={11} />
              </span>
              <span className="text-ui">{routine.name}</span>
              {routine.timesPerWeek && <span className="font-normal tabular-nums text-ink-tertiary">{week.done} of {week.target} this week</span>}
            </button>
          </Fragment>
        );
      })}
    </section>
  );
}
