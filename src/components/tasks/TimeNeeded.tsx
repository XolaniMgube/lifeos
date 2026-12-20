import { formatMinutes, totalEstimate } from '@/lib/tasks';
import type { Task } from '@/store/useStore';

/** "about 5h" for a list of tasks. A plus sign means some have no estimate. */
export function TimeNeeded({ tasks }: { tasks: Task[] }) {
  const { minutes, missing } = totalEstimate(tasks);
  if (!minutes) return null;
  return (
    <span className="text-xs font-normal tabular-nums text-ink-tertiary" title={missing ? `${missing} without an estimate` : undefined}>
      about {formatMinutes(minutes)}{missing > 0 && '+'}
    </span>
  );
}
