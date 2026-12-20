import { formatMoney } from '@/lib/money';
import type { Routine } from '@/lib/routines';
import type { Task } from '@/store/useStore';

/** `paused` is shown as "Later". */
export type GoalStatus = 'active' | 'paused' | 'done' | 'dropped';

export type Goal = {
  id: string;
  userId: string; // author
  workspaceId: string;
  title: string;
  status: GoalStatus;
  createdAt: string; // ISO datetime
  completedAt?: string;
  targetDate?: string; // 'YYYY-MM-DD'
  why?: string;
  /** What is counted, such as "books". `MONEY` means an amount in rand. */
  metricLabel?: string;
  currentValue?: number;
  targetValue?: number;
};

export const MONEY = 'ZAR';
export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = { active: 'Active', paused: 'Later', done: 'Done', dropped: 'Dropped' };

/** More active goals than this in one workspace start under "Later". */
export const ACTIVE_LIMIT = 3;

/** "3 of 12 books", "R 500 of R 20 000", or nothing for a goal without a number. */
export function progressOf({ metricLabel, currentValue = 0, targetValue }: Goal): { text: string; share?: number } | null {
  if (!metricLabel) return null;
  const money = metricLabel === MONEY;
  const show = (n: number) => (money ? formatMoney(n) : String(n));
  return {
    text: `${show(currentValue)}${targetValue ? ` of ${show(targetValue)}` : ''}${money ? ' saved' : ` ${metricLabel}`}`,
    share: targetValue ? Math.min(1, currentValue / targetValue) : undefined,
  };
}

/** Goals that nobody is doing anything about: no open task and no routine. */
export const withoutPlan = (goals: Goal[], tasks: Task[], routines: Routine[]) =>
  goals.filter(
    (g) =>
      g.status === 'active' &&
      !tasks.some((t) => t.goalId === g.id && t.status === 'open') &&
      !routines.some((r) => r.goalId === g.id && !r.pausedAt)
  );
