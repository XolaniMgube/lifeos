import { describe, expect, it } from 'vitest';
import type { Task } from '@/store/useStore';
import { MONEY, progressOf, withoutPlan, type Goal } from './goals';
import { isPlannedOn, lastFourWeeks, mondayOf, routinesOn, scheduleLabel, weekCount, weekdayOf, type Routine, type RoutineCheck } from './routines';

const routine = (patch: Partial<Routine> = {}): Routine => ({ id: 'r', userId: 'me', name: 'Walk', part: 'morning', days: [1, 2, 3, 4, 5, 6, 7], ...patch });
const check = (doneOn: string, routineId = 'r'): RoutineCheck => ({ routineId, userId: 'me', doneOn });
const goal = (patch: Partial<Goal> = {}): Goal => ({ id: 'g', userId: 'me', workspaceId: 'w', title: 'G', status: 'active', createdAt: '', ...patch });

// 2026-12-20 is a Sunday.
describe('weeks', () => {
  it('run from Monday to Sunday', () => {
    expect([weekdayOf('2026-12-20'), weekdayOf('2026-12-21')]).toEqual([7, 1]);
    expect([mondayOf('2026-12-20'), mondayOf('2026-12-21')]).toEqual(['2026-12-14', '2026-12-21']);
    const days = lastFourWeeks('2026-12-20');
    expect([days.length, days[0], days[27]]).toEqual([28, '2026-11-23', '2026-12-20']);
  });

  it('are counted on their own', () => {
    const checks = [check('2026-12-13'), check('2026-12-14'), check('2026-12-20'), check('2026-12-21'), check('2026-12-15', 'other')];
    expect(weekCount(routine({ timesPerWeek: 3 }), checks, '2026-12-16')).toEqual({ done: 2, target: 3 });
    expect(weekCount(routine({ days: [1, 5] }), checks, '2026-12-21')).toEqual({ done: 1, target: 2 });
  });
});

it('describes how often', () => {
  expect([
    scheduleLabel(routine()),
    scheduleLabel(routine({ days: [5, 4, 3, 2, 1] })),
    scheduleLabel(routine({ days: [6, 1] })),
    scheduleLabel(routine({ timesPerWeek: 1 })),
    scheduleLabel(routine({ timesPerWeek: 3 })),
  ]).toEqual(['Every day', 'Weekdays', 'Mon, Sat', 'Once a week', '3 times a week']);
});

it('shows what a day asks for, and what was done anyway', () => {
  const weekday = routine({ id: 'a', days: [1, 2, 3, 4, 5] });
  const any = routine({ id: 'b', part: 'evening', timesPerWeek: 2 });
  const paused = routine({ id: 'c', pausedAt: '2026-12-01' });
  expect(isPlannedOn(weekday, '2026-12-20')).toBe(false);
  expect(routinesOn([any, paused, weekday], [], '2026-12-20').map((r) => r.id)).toEqual(['b']);
  expect(routinesOn([any, paused, weekday], [check('2026-12-20', 'a')], '2026-12-20').map((r) => r.id)).toEqual(['a', 'b']);
});

describe('goals', () => {
  it('show a number only when they have one', () => {
    expect(progressOf(goal())).toBeNull();
    expect(progressOf(goal({ metricLabel: 'books' }))).toEqual({ text: '0 books', share: undefined });
    expect(progressOf(goal({ metricLabel: 'books', currentValue: 15, targetValue: 12 }))).toEqual({ text: '15 of 12 books', share: 1 });
    const saved = progressOf(goal({ metricLabel: MONEY, currentValue: 500, targetValue: 2000 }))!;
    expect(saved.share).toBe(0.25);
    expect(saved.text).toMatch(/^R.*500.* of R.*2.000.* saved$/);
  });

  it('need an open task or a running routine', () => {
    const task = (patch: Partial<Task>): Task => ({ id: 't', title: 't', status: 'open', priority: 'medium', createdAt: '', userId: 'me', workspaceId: 'w', goalId: 'g', ...patch });
    const left = (tasks: Task[], routines: Routine[]) => withoutPlan([goal(), goal({ id: 'later', status: 'paused' })], tasks, routines).map((g) => g.id);
    expect(left([], [])).toEqual(['g']);
    expect(left([task({ status: 'done' })], [routine({ goalId: 'g', pausedAt: 'x' })])).toEqual(['g']);
    expect(left([task({})], [])).toEqual([]);
    expect(left([], [routine({ goalId: 'g' })])).toEqual([]);
  });
});
