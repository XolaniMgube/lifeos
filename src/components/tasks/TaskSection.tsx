import type { Task } from '@/store/useStore';
import { TaskList } from './TaskRow';

/** A titled card of tasks. Renders nothing when empty unless `empty` is given. */
export function TaskSection({
  title,
  tasks,
  showWorkspace,
  hideProject,
  compact,
  limit = 6,
  action,
  empty,
}: {
  title: string;
  tasks: Task[];
  showWorkspace?: boolean;
  hideProject?: boolean;
  compact?: boolean;
  limit?: number;
  action?: React.ReactNode;
  empty?: string;
}) {
  if (!tasks.length && !empty) return null;
  const hidden = tasks.length - limit;
  return (
    <section className="card overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2.5 pt-3.5">
        <h2 className="section-title">
          {title} {tasks.length > 0 && <span className="count ml-1">{tasks.length}</span>}
        </h2>
        {action}
      </div>
      <div className="border-t border-line/60">
        {tasks.length ? (
          <TaskList tasks={tasks.slice(0, limit)} showWorkspace={showWorkspace} hideProject={hideProject} compact={compact} label={title} />
        ) : (
          <p className="px-4 py-3 text-ui text-ink-tertiary">{empty}</p>
        )}
        {hidden > 0 && <p className="border-t border-line/60 px-4 py-2.5 text-xs text-ink-tertiary">and {hidden} more</p>}
      </div>
    </section>
  );
}
