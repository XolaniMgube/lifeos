'use client';

import type { CSSProperties } from 'react';
import { Icon } from '@/components/ui/Icon';
import { WorkspaceLabel } from '@/components/workspace/WorkspaceMark';
import { useRole } from '@/hooks/useWorkspaces';
import { formatDue, localDate } from '@/lib/dates';
import { formatMinutes } from '@/lib/tasks';
import { hasRole, personName } from '@/lib/workspaces';
import { quickEdit } from '@/store/actions';
import { useStore, type Task } from '@/store/useStore';
import { useUi } from '@/store/useUi';
import { CompleteButton } from './CompleteButton';

type RowOptions = { showWorkspace?: boolean; hideProject?: boolean; compact?: boolean };

/** Lets the browser track this task's element while the page rearranges. */
export const taskMotion = (id: string) => ({ viewTransitionName: `task-${id}` }) as CSSProperties;

/** `compact` is for narrow columns: details sit under the title at every width. */
export function TaskRow({ task, showWorkspace = false, hideProject = false, compact = false, moves = false }: RowOptions & { task: Task; moves?: boolean }) {
  const openTask = useUi((s) => s.openTask);
  const setDraggingTask = useUi((s) => s.setDraggingTask);
  const dragging = useUi((s) => s.draggingTaskId === task.id);
  const workspace = useStore((s) => s.directory.workspaces.find((w) => w.id === task.workspaceId));
  const area = useStore((s) => s.directory.areas.find((a) => a.id === task.areaId));
  const project = useStore((s) => s.directory.projects.find((p) => p.id === task.projectId));
  // The project says more than the department it falls under.
  const context = (!hideProject && project?.name) || area?.name;
  const userId = useStore((s) => s.userId);
  const assignee = useStore((s) => s.directory.profiles.find((p) => p.id === task.assigneeId));
  const isOpen = task.status === 'open';
  const canMove = hasRole(useRole(task.workspaceId), 'member') && isOpen;
  const due = isOpen && task.dueDate ? formatDue(task.dueDate) : null;
  const flagged = isOpen && task.priority === 'high';
  const othersTask = task.assigneeId && task.assigneeId !== userId;

  return (
    <li
      style={moves ? taskMotion(task.id) : undefined}
      draggable={canMove}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', task.title);
        event.dataTransfer.effectAllowed = 'move';
        setDraggingTask(task.id);
      }}
      onDragEnd={() => setDraggingTask(null)}
      className={`group/row relative flex items-center bg-bg-surface pr-4 transition-colors duration-150 hover:bg-bg-raised ${dragging ? 'opacity-50' : ''}`}
    >
      <CompleteButton task={task} />
      <button
        onClick={() => openTask(task.id)}
        className={`flex min-h-[52px] min-w-0 flex-1 gap-x-4 py-2 text-left ${compact ? 'flex-col justify-center' : 'flex-col justify-center xl:min-h-[46px] xl:flex-row xl:items-center xl:justify-start'}`}
      >
        <span className={`min-w-0 truncate text-sm ${compact ? 'w-full' : 'w-full xl:w-auto xl:flex-1'} ${isOpen ? 'text-ink-primary' : 'text-ink-tertiary line-through'}`}>
          {task.title}
        </span>
        {((showWorkspace && workspace) || context || othersTask) && (
          <span className={`mt-0.5 flex min-w-0 items-center gap-2.5 text-xs text-ink-tertiary ${compact ? '' : 'xl:mt-0 xl:max-w-[45%] xl:shrink-0'}`}>
            {othersTask && <span className="truncate">{personName(assignee)}</span>}
            {context && <span className="truncate">{context}</span>}
            {showWorkspace && workspace && <WorkspaceLabel workspace={workspace} />}
          </span>
        )}
      </button>
      <span className="relative ml-3 flex shrink-0 items-center gap-2.5">
        {canMove && <Reschedule task={task} />}
        {/* Wide rows keep these slots when empty, so the columns line up. */}
        <span className={`text-warn empty:hidden ${compact ? '' : 'xl:w-[15px] xl:empty:block'}`} title={flagged ? 'High priority' : undefined}>
          {flagged && (
            <>
              <Icon name="flag" size={15} />
              <span className="sr-only">High priority</span>
            </>
          )}
        </span>
        <span className={`whitespace-nowrap text-xs tabular-nums text-ink-tertiary empty:hidden ${compact ? '' : 'xl:w-12 xl:text-right xl:empty:block'}`} title={isOpen && task.estimateMinutes ? 'Time needed' : undefined}>
          {isOpen && task.estimateMinutes && (
            <>
              <span className="sr-only">Needs </span>
              {formatMinutes(task.estimateMinutes)}
            </>
          )}
        </span>
        <span className={`text-xs tabular-nums empty:hidden ${compact ? '' : 'xl:min-w-[4.75rem] xl:text-right xl:empty:block'} ${due?.overdue ? 'font-medium text-danger' : 'text-ink-tertiary'}`}>{due?.label}</span>
      </span>
    </li>
  );
}

/** The likeliest date change, one click away. Touch screens use the task panel. */
function Reschedule({ task }: { task: Task }) {
  const today = localDate();
  const later = task.dueDate && task.dueDate <= today;
  const label = later ? `Move ${task.title} to tomorrow` : `Do ${task.title} today`;
  return (
    <button
      onClick={() =>
        later
          ? quickEdit(task, { dueDate: localDate(1) }, 'Moved to tomorrow')
          : quickEdit(task, { dueDate: today }, 'Moved to today')
      }
      aria-label={label}
      title={later ? 'Move to tomorrow' : 'Do today'}
      className="absolute right-full top-1/2 mr-2 hidden h-8 -translate-y-1/2 items-center gap-1 rounded-control border border-line bg-bg-raised px-2 text-2xs font-medium text-ink-secondary opacity-0 shadow-[0_0_0_6px_rgb(var(--bg-raised))] transition-opacity duration-150 hover:text-accent focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:hover)]:inline-flex"
    >
      <Icon name={later ? 'arrow' : 'today'} size={14} />
      {later ? 'Tomorrow' : 'Today'}
    </button>
  );
}

export function TaskList({ tasks, label, ...options }: RowOptions & { tasks: Task[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-line/60">
      {tasks.map((task) => (
        // Animating hundreds of rows at once would cost more than it adds.
        <TaskRow key={task.id} task={task} moves={tasks.length <= 40} {...options} />
      ))}
    </ul>
  );
}
