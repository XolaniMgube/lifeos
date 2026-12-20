import type { Task, TaskPriority } from '@/store/useStore';
import { localDate, localDayOf } from '@/lib/dates';

export const PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];
export const PRIORITY_LABEL: Record<TaskPriority, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const PRIORITY_ORDER: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export function compareTasks(a: Task, b: Task): number {
  return (
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

export const ESTIMATES = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 720, 960, 1440];

/** "45m", "2h" or "1h 30m". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours}h`, rest && `${rest}m`].filter(Boolean).join(' ');
}

/** The time all these tasks need together, and how many do not say. */
export function totalEstimate(tasks: Task[]) {
  const known = tasks.filter((t) => t.estimateMinutes);
  return { minutes: known.reduce((sum, t) => sum + t.estimateMinutes!, 0), missing: tasks.length - known.length };
}

/** Mine means assigned to me, or written by me and assigned to nobody. */
export function isMine(task: Task, userId: string | null): boolean {
  return task.assigneeId ? task.assigneeId === userId : task.userId === userId;
}

export function summarize(tasks: Task[], today = localDate()) {
  const weekEnd = localDate(7, new Date(`${today}T12:00:00`));
  const open = tasks.filter((t) => t.status === 'open').sort(compareTasks);
  const byDate = (a: Task, b: Task) =>
    (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || compareTasks(a, b);

  return {
    open,
    overdue: open.filter((t) => t.dueDate && t.dueDate < today).sort(byDate),
    dueToday: open.filter((t) => t.dueDate === today),
    thisWeek: open.filter((t) => t.dueDate && t.dueDate > today && t.dueDate <= weekEnd).sort(byDate),
    undatedHigh: open.filter((t) => !t.dueDate && t.priority === 'high'),
    doneToday: tasks
      .filter((t) => t.status === 'done' && t.completedAt && localDayOf(t.completedAt) === today)
      .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
  };
}

/** Today and the six days after it. Overdue work counts as today's. */
export function weekAhead(open: Task[], today = localDate()) {
  const from = new Date(`${today}T12:00:00`);
  return Array.from({ length: 7 }, (_, offset) => {
    const date = localDate(offset, from);
    return { date, tasks: open.filter((t) => (offset ? t.dueDate === date : t.dueDate && t.dueDate <= today)) };
  });
}

/** How many tasks were completed on each of the last `days` days, oldest first. */
export function completedPerDay(tasks: Task[], days = 14, today = localDate()) {
  const counts = new Map<string, number>();
  for (const t of tasks) {
    if (t.status !== 'done' || !t.completedAt) continue;
    const day = localDayOf(t.completedAt);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const from = new Date(`${today}T12:00:00`);
  return Array.from({ length: days }, (_, i) => {
    const date = localDate(i - days + 1, from);
    return { date, count: counts.get(date) ?? 0 };
  });
}

export type TaskView = 'open' | 'today' | 'upcoming' | 'completed';
export type TaskGroup = { key: string; label: string; tasks: Task[] };

export function inView(task: Task, view: TaskView, today = localDate()): boolean {
  if (view === 'completed') return task.status !== 'open';
  if (task.status !== 'open') return false;
  if (view === 'today') return Boolean(task.dueDate && task.dueDate <= today);
  if (view === 'upcoming') return Boolean(task.dueDate && task.dueDate > today);
  return true;
}

export function groupTasks(tasks: Task[], view: TaskView, today = localDate()): TaskGroup[] {
  const visible = tasks.filter((t) => inView(t, view, today));
  const recent = (a: Task, b: Task) =>
    (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt);

  const groups: TaskGroup[] =
    view === 'completed'
      ? [
          { key: 'done', label: 'Completed', tasks: visible.filter((t) => t.status === 'done').sort(recent) },
          { key: 'cancelled', label: 'Not doing', tasks: visible.filter((t) => t.status === 'cancelled').sort(recent) },
        ]
      : (() => {
          const week = localDate(7, new Date(`${today}T12:00:00`));
          const pick = (test: (due?: string) => boolean) =>
            visible.filter((t) => test(t.dueDate)).sort(compareTasks);
          return [
            { key: 'overdue', label: 'Overdue', tasks: pick((d) => !!d && d < today) },
            { key: 'today', label: 'Today', tasks: pick((d) => d === today) },
            { key: 'week', label: 'Next 7 days', tasks: pick((d) => !!d && d > today && d <= week) },
            { key: 'later', label: 'Later', tasks: pick((d) => !!d && d > week) },
            { key: 'none', label: 'No date', tasks: pick((d) => !d) },
          ];
        })();

  return groups.filter((g) => g.tasks.length > 0);
}

/** These links belong to one workspace, so a move clears them. */
export function moveToWorkspace(task: Task, workspaceId: string): Partial<Task> {
  return {
    workspaceId,
    areaId: undefined,
    goalId: undefined,
    assigneeId: undefined,
    ...(task.projectId && { projectId: undefined }),
  };
}

/** Keeps completedAt in step with the status. */
export function withCompletion(patch: Partial<Task>, now = new Date()): Partial<Task> {
  if (!patch.status || 'completedAt' in patch) return patch;
  return { ...patch, completedAt: patch.status === 'done' ? now.toISOString() : undefined };
}
