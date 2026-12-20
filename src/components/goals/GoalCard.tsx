'use client';

import { InlineAdd } from '@/components/tasks/InlineAdd';
import { TaskList } from '@/components/tasks/TaskRow';
import { Icon } from '@/components/ui/Icon';
import { useRole } from '@/hooks/useWorkspaces';
import { formatDay } from '@/lib/dates';
import { MONEY, progressOf, type Goal } from '@/lib/goals';
import { weekCount } from '@/lib/routines';
import { compareTasks } from '@/lib/tasks';
import { hasRole } from '@/lib/workspaces';
import { countTowards, saveGoal } from '@/store/actions';
import { useStore } from '@/store/useStore';

const SHOWN = 3;

/** An active goal: how far it is, and what moves it forward. */
export function GoalCard({ goal, today, onEdit }: { goal: Goal; today: string; onEdit: () => void }) {
  const canEdit = hasRole(useRole(goal.workspaceId), 'member');
  const tasks = useStore((s) => s.tasks.tasks).filter((t) => t.goalId === goal.id && t.status === 'open').sort(compareTasks);
  const checks = useStore((s) => s.directory.routineChecks);
  const routines = useStore((s) => s.directory.routines).filter((r) => r.goalId === goal.id && !r.pausedAt);
  const progress = progressOf(goal);
  const reached = progress?.share === 1;
  const late = goal.targetDate && goal.targetDate < today;

  return (
    <li className="card flex flex-col overflow-hidden">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="display-font min-w-0 text-base leading-6">{goal.title}</h3>
          {canEdit && <button onClick={onEdit} aria-label={`Edit ${goal.title}`} className="btn btn-ghost -mr-2 -mt-1 !h-8 !px-2.5">Edit</button>}
        </div>
        {goal.why && <p className="mt-0.5 line-clamp-2 text-ui text-ink-secondary">{goal.why}</p>}
        {goal.targetDate && (
          <p className={`mt-1 text-xs ${late ? 'text-warn' : 'text-ink-tertiary'}`}>
            {late ? 'Was planned for' : 'By'} {formatDay(goal.targetDate, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        )}
        {progress && (
          <div className="mt-3">
            <div className="flex min-h-9 items-center justify-between gap-3">
              <p className="text-sm font-medium tabular-nums">{progress.text}</p>
              {canEdit && (reached ? (
                <button onClick={() => void saveGoal({ ...goal, status: 'done' })} className="btn btn-primary !h-9"><Icon name="check" size={15} />Mark as done</button>
              ) : goal.metricLabel === MONEY ? (
                <button onClick={onEdit} className="btn btn-quiet !h-9">Update</button>
              ) : (
                <button onClick={() => void countTowards(goal)} aria-label={`One more for ${goal.title}`} className="btn btn-quiet !h-9"><Icon name="plus" size={15} />1</button>
              ))}
            </div>
            {progress.share !== undefined && (
              <div role="progressbar" aria-label={goal.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.share * 100)} className="mt-2 h-1.5 overflow-hidden rounded-full bg-accent/15">
                <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${progress.share * 100}%` }} />
              </div>
            )}
          </div>
        )}
        {routines.map((r) => {
          const week = weekCount(r, checks, today);
          return <p key={r.id} className="mt-2 text-xs text-ink-tertiary">Routine: {r.name}, {week.done} of {week.target} this week</p>;
        })}
      </div>
      <div className="mt-auto border-t border-line/60">
        {tasks.length > 0 ? (
          <TaskList tasks={tasks.slice(0, SHOWN)} compact label={`Next steps for ${goal.title}`} />
        ) : (
          routines.length === 0 && <p className="px-4 pt-3 text-ui text-ink-tertiary">Nothing is planned for this yet.</p>
        )}
        {tasks.length > SHOWN && <p className="border-t border-line/60 px-4 py-2.5 text-xs text-ink-tertiary">and {tasks.length - SHOWN} more</p>}
        {canEdit && <InlineAdd defaults={{ workspaceId: goal.workspaceId, goalId: goal.id }} placeholder="Add a next step" />}
      </div>
    </li>
  );
}
