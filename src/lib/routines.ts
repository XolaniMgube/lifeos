// Things done regularly. They belong to a person, not to a workspace, and are
// never overdue: a day that was missed is just a day without a tick.

import { localDate } from '@/lib/dates';

export type DayPart = 'morning' | 'day' | 'evening';

export type Routine = {
  id: string;
  userId: string;
  name: string;
  part: DayPart;
  /** Monday is 1, Sunday is 7. Ignored when `timesPerWeek` is set. */
  days: number[];
  /** On any days, this many times from Monday to Sunday. */
  timesPerWeek?: number;
  goalId?: string;
  pausedAt?: string;
};

export type RoutineCheck = { routineId: string; userId: string; doneOn: string };

export const PART_LABEL: Record<DayPart, string> = { morning: 'Morning', day: 'During the day', evening: 'Evening' };
export const PARTS = Object.keys(PART_LABEL) as DayPart[];
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
export const WEEKDAYS = [1, 2, 3, 4, 5];
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const at = (date: string) => new Date(`${date}T12:00:00`);
/** Monday is 1, Sunday is 7. */
export const weekdayOf = (date: string) => at(date).getDay() || 7;
export const mondayOf = (date: string) => localDate(1 - weekdayOf(date), at(date));

const sameDays = (a: number[], b: number[]) => a.length === b.length && b.every((day) => a.includes(day));

export function scheduleLabel({ days, timesPerWeek }: Pick<Routine, 'days' | 'timesPerWeek'>): string {
  if (timesPerWeek) return timesPerWeek === 1 ? 'Once a week' : `${timesPerWeek} times a week`;
  if (sameDays(days, EVERY_DAY)) return 'Every day';
  if (sameDays(days, WEEKDAYS)) return 'Weekdays';
  return [...days].sort().map((day) => DAY_NAMES[day - 1].slice(0, 3)).join(', ');
}

export const isPlannedOn = (routine: Routine, date: string) => Boolean(routine.timesPerWeek) || routine.days.includes(weekdayOf(date));

/** In the order of the day, then by name. */
export const sortRoutines = (routines: Routine[]) =>
  [...routines].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || a.name.localeCompare(b.name));

/** What to show on a day: what is planned, and anything done anyway. */
export const routinesOn = (routines: Routine[], checks: RoutineCheck[], date: string) =>
  sortRoutines(
    routines.filter((r) => checks.some((c) => c.routineId === r.id && c.doneOn === date) || (!r.pausedAt && isPlannedOn(r, date)))
  );

/** Times done in the week of this date, against the plan. */
export function weekCount(routine: Routine, checks: RoutineCheck[], date: string) {
  const from = mondayOf(date);
  const to = localDate(6, at(from));
  return {
    done: checks.filter((c) => c.routineId === routine.id && c.doneOn >= from && c.doneOn <= to).length,
    target: routine.timesPerWeek ?? routine.days.length,
  };
}

/** Four whole weeks, Monday to Sunday, ending with this one. */
export const lastFourWeeks = (today: string) => Array.from({ length: 28 }, (_, i) => localDate(i - 21, at(mondayOf(today))));
