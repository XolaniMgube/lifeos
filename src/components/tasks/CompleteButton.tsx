'use client';

import { Icon } from '@/components/ui/Icon';
import { useRole } from '@/hooks/useWorkspaces';
import { hasRole } from '@/lib/workspaces';
import { quickEdit } from '@/store/actions';
import type { Task } from '@/store/useStore';

export function CompleteButton({ task }: { task: Task }) {
  const canEdit = hasRole(useRole(task.workspaceId), 'member');
  const done = task.status === 'done';
  const label = done ? `Reopen ${task.title}` : task.status === 'cancelled' ? `Restore ${task.title}` : `Complete ${task.title}`;
  return (
    <button
      onClick={() =>
        task.status === 'open'
          ? quickEdit(task, { status: 'done' }, 'Task completed')
          : quickEdit(task, { status: 'open' }, 'Task reopened')
      }
      disabled={!canEdit}
      aria-label={label}
      title={label}
      className="group/check grid h-11 w-11 shrink-0 place-items-center rounded-control disabled:cursor-not-allowed"
    >
      <span
        className={`grid h-5 w-5 place-items-center rounded-full border-[1.5px] transition-colors duration-150 group-active/check:scale-90 ${
          done
            ? 'check-pop border-accent bg-accent text-bg-raised'
            : 'border-ink-faint text-transparent group-hover/check:border-accent group-hover/check:bg-accent/10 group-hover/check:text-accent'
        }`}
      >
        <Icon name={task.status === 'cancelled' ? 'close' : 'check'} size={12} className={task.status === 'cancelled' ? 'text-ink-faint' : ''} />
      </span>
    </button>
  );
}
