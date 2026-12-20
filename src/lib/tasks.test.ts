import { describe, expect, it } from 'vitest';
import type { Task } from '@/store/useStore';
import { formatDue } from './dates';
import { taskPatchToDb } from './db';
import { completedPerDay, formatMinutes, groupTasks, isMine, moveToWorkspace, summarize, totalEstimate, weekAhead, withCompletion } from './tasks';
import { findWorkspace, hasRole, workspaceKey, type Workspace } from './workspaces';

const TODAY = '2026-12-19';
let n = 0;
const task = (patch: Partial<Task> = {}): Task => ({
  id: String(++n),
  userId: 'me',
  workspaceId: 'w1',
  title: 'Task',
  status: 'open',
  priority: 'medium',
  createdAt: '2026-12-01T08:00:00.000Z',
  ...patch,
});

describe('summarize', () => {
  it('puts each open task in exactly one date bucket', () => {
    const s = summarize(
      [
        task({ dueDate: '2026-12-18' }),
        task({ dueDate: TODAY }),
        task({ dueDate: '2026-12-26' }),
        task({ dueDate: '2026-12-27' }),
        task({ priority: 'high' }),
      ],
      TODAY
    );
    expect([s.overdue, s.dueToday, s.thisWeek, s.undatedHigh].map((l) => l.length)).toEqual([1, 1, 1, 1]);
    expect(s.open).toHaveLength(5);
  });

  it('counts completions by local day, not UTC day', () => {
    // 00:30 on the 19th in Johannesburg is still the 18th in UTC.
    const s = summarize([task({ status: 'done', completedAt: '2026-12-18T22:30:00.000Z' })], TODAY);
    expect(s.doneToday).toHaveLength(1);
  });
});

describe('weekAhead', () => {
  it('covers seven days and carries overdue work into today', () => {
    const open = [task({ dueDate: '2026-12-01' }), task({ dueDate: TODAY }), task({ dueDate: '2026-12-25' }), task({ dueDate: '2026-12-26' }), task()];
    const week = weekAhead(open, TODAY);
    expect(week.map((d) => d.tasks.length)).toEqual([2, 0, 0, 0, 0, 0, 1]);
    expect(week[6].date).toBe('2026-12-25');
  });
});

describe('completedPerDay', () => {
  it('counts finished work by local day, oldest first', () => {
    const done = (completedAt: string) => task({ status: 'done', completedAt });
    const days = completedPerDay(
      [done('2026-12-18T22:30:00.000Z'), done('2026-12-18T10:00:00.000Z'), done('2026-11-01T10:00:00.000Z'), task({ status: 'cancelled' })],
      3,
      TODAY
    );
    expect(days).toEqual([{ date: '2026-12-17', count: 0 }, { date: '2026-12-18', count: 1 }, { date: TODAY, count: 1 }]);
  });
});

describe('groupTasks', () => {
  it('separates overdue from today and drops empty groups', () => {
    const groups = groupTasks([task({ dueDate: '2026-12-10' }), task({ dueDate: TODAY }), task()], 'open', TODAY);
    expect(groups.map((g) => g.key)).toEqual(['overdue', 'today', 'none']);
  });

  it('sorts by priority, then date', () => {
    const [group] = groupTasks(
      [task({ title: 'b', dueDate: '2026-12-22' }), task({ title: 'c', priority: 'high', dueDate: '2026-12-24' }), task({ title: 'a', dueDate: '2026-12-21' })],
      'upcoming',
      TODAY
    );
    expect(group.tasks.map((t) => t.title)).toEqual(['c', 'a', 'b']);
  });
});

describe('isMine', () => {
  it('follows the assignee, and falls back to the author', () => {
    expect(isMine(task(), 'me')).toBe(true);
    expect(isMine(task({ assigneeId: 'other' }), 'me')).toBe(false);
    expect(isMine(task({ userId: 'other', assigneeId: 'me' }), 'me')).toBe(true);
    expect(isMine(task({ userId: 'other' }), 'me')).toBe(false);
  });
});

describe('patches', () => {
  it('stamps and clears completion with the status', () => {
    const now = new Date('2026-12-19T10:00:00Z');
    expect(withCompletion({ status: 'done' }, now)).toEqual({ status: 'done', completedAt: now.toISOString() });
    expect(taskPatchToDb(withCompletion({ status: 'open' }))).toEqual({ status: 'open', completed_at: null });
    expect(withCompletion({ title: 'x' })).toEqual({ title: 'x' });
  });

  it('sends only what changed, so concurrent edits to other fields survive', () => {
    expect(taskPatchToDb({ dueDate: undefined })).toEqual({ due_date: null });
  });

  it('clears workspace-bound links on a move', () => {
    expect(taskPatchToDb(moveToWorkspace(task(), 'w2'))).toEqual({ workspace_id: 'w2', area_id: null, goal_id: null, assignee_id: null });
  });
});

describe('formatDue', () => {
  it('labels relative days', () => {
    expect(formatDue('2026-12-16', TODAY)).toEqual({ label: '3d overdue', overdue: true });
    expect(formatDue(TODAY, TODAY).label).toBe('Today');
    expect(formatDue('2026-12-20', TODAY).label).toBe('Tomorrow');
  });
});

describe('workspaces', () => {
  const ws = (id: string, slug: string) => ({ id, slug }) as Workspace;

  it('uses ids in links when two workspaces share a slug', () => {
    const all = [ws('1', 'acme'), ws('2', 'acme'), ws('3', 'solo')];
    expect(all.map((w) => workspaceKey(w, all))).toEqual(['1', '2', 'solo']);
    expect(findWorkspace('acme', all)).toBeUndefined();
    expect(findWorkspace('2', all)?.id).toBe('2');
  });

  it('ranks roles', () => {
    expect(hasRole('admin', 'member')).toBe(true);
    expect(hasRole('viewer', 'member')).toBe(false);
    expect(hasRole(undefined, 'viewer')).toBe(false);
  });
});

it('adds up the time needed, and says how many tasks do not tell', () => {
  expect(totalEstimate([task({ estimateMinutes: 90 }), task({ estimateMinutes: 45 }), task()])).toEqual({ minutes: 135, missing: 1 });
  expect([45, 60, 90, 1440].map(formatMinutes)).toEqual(['45m', '1h', '1h 30m', '24h']);
});
