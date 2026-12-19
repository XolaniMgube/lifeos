'use client';

import { useState } from 'react';
import { SaveIndicator } from '@/components/SaveIndicator';
import { Confirm } from '@/components/ui/Confirm';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { WorkspaceLabel } from '@/components/workspace/WorkspaceMark';
import { features } from '@/config/features';
import { useRole } from '@/hooks/useWorkspaces';
import { moveToWorkspace } from '@/lib/tasks';
import { hasRole } from '@/lib/workspaces';
import { editTask, removeTask } from '@/store/actions';
import { useStore, type Task } from '@/store/useStore';
import { AreaSelect, AssigneeSelect, PrioritySelect, ProjectSelect, useAreaLabel, useAssignable, useProjectOptions, WorkspaceSelect } from './TaskFields';

export function TaskPanel({ task, onClose }: { task: Task; onClose: () => void }) {
  const workspace = useStore((s) => s.directory.workspaces.find((w) => w.id === task.workspaceId));
  const userId = useStore((s) => s.userId);
  const goals = useStore((s) => s.goals.goals);
  const role = useRole(task.workspaceId);
  const canEdit = hasRole(role, 'member');
  // Same rule as the database: its author, or an administrator.
  const canRemove = canEdit && (task.userId === userId || hasRole(role, 'admin'));
  const areaLabel = useAreaLabel(task.workspaceId);
  const people = useAssignable(task.workspaceId);
  const projects = useProjectOptions(task.workspaceId, task.projectId);
  const [title, setTitle] = useState(task.title);
  const [confirming, setConfirming] = useState<'delete' | string | null>(null);
  const moveTarget = useStore((s) => s.directory.workspaces.find((w) => w.id === confirming));
  const edit = (patch: Partial<Task>) => editTask(task.id, patch);

  function requestMove(id: string) {
    // Moving drops links that belong to the old workspace, so say so first.
    if (task.areaId || task.projectId || task.assigneeId || task.goalId) setConfirming(id);
    else edit(moveToWorkspace(task, id));
  }

  return (
    <Dialog label={`Task: ${task.title}`} variant="right" onClose={onClose}>
      <div className="flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 px-5">
          <span className="min-w-0 text-xs font-medium text-ink-secondary">{workspace && <WorkspaceLabel workspace={workspace} />}</span>
          <span className="ml-auto min-w-0"><SaveIndicator inline /></span>
          <button onClick={onClose} className="btn btn-ghost btn-icon -mr-2" aria-label="Close task">
            <Icon name="close" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-6">
          <div>
            <textarea
              aria-label="Title"
              rows={2}
              value={title}
              readOnly={!canEdit}
              onChange={(e) => {
                const next = e.target.value.replace(/\n/g, ' ');
                setTitle(next);
                if (next.trim()) edit({ title: next.trim() });
              }}
              onBlur={() => !title.trim() && setTitle(task.title)}
              className="-mx-2 w-[calc(100%+1rem)] resize-none rounded-control [field-sizing:content] bg-transparent px-2 py-1 text-lg font-semibold leading-snug hover:bg-bg-inset/60 focus:bg-bg-inset/60 focus:outline-none"
            />
            {!canEdit && <p className="mt-1 text-xs text-ink-tertiary">You have view-only access to this workspace.</p>}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <div>
              <label htmlFor="task-due" className="label">Due date</label>
              <input id="task-due" type="date" disabled={!canEdit} value={task.dueDate ?? ''} onChange={(e) => edit({ dueDate: e.target.value || undefined })} className="field" />
            </div>
            <div>
              <label htmlFor="task-priority" className="label">Priority</label>
              <PrioritySelect id="task-priority" disabled={!canEdit} value={task.priority} onChange={(priority) => edit({ priority })} />
            </div>
            <div>
              <label htmlFor="task-ws" className="label">Workspace</label>
              <WorkspaceSelect id="task-ws" disabled={!canRemove} value={task.workspaceId} onChange={requestMove} />
            </div>
            <div>
              <label htmlFor="task-area" className="label">{areaLabel}</label>
              <AreaSelect id="task-area" disabled={!canEdit} workspaceId={task.workspaceId} value={task.areaId} onChange={(areaId) => edit({ areaId })} />
            </div>
            {projects.length > 0 && (
              <div className="col-span-2">
                <label htmlFor="task-project" className="label">Project</label>
                <ProjectSelect id="task-project" disabled={!canEdit} options={projects} value={task.projectId} onChange={(projectId) => edit({ projectId })} />
              </div>
            )}
            {people.length > 0 && (
              <div>
                <label htmlFor="task-assignee" className="label">Assignee</label>
                <AssigneeSelect id="task-assignee" disabled={!canEdit} people={people} value={task.assigneeId} onChange={(assigneeId) => edit({ assigneeId })} />
              </div>
            )}
            {features.goals && (
              <div>
                <label htmlFor="task-goal" className="label">Goal</label>
                <select id="task-goal" disabled={!canEdit} value={task.goalId ?? ''} onChange={(e) => edit({ goalId: e.target.value || undefined })} className="field">
                  <option value="">None</option>
                  {goals
                    .filter((g) => g.workspaceId === task.workspaceId && (g.id === task.goalId || g.status === 'active' || g.status === 'paused'))
                    .map((g) => (
                      <option key={g.id} value={g.id}>{g.title}</option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {moveTarget && (
            <Confirm
              message={`Move to ${moveTarget.name}? Its ${areaLabel.toLowerCase()}, project, assignee and goal links will be cleared.`}
              action="Move task"
              onCancel={() => setConfirming(null)}
              onConfirm={() => {
                edit(moveToWorkspace(task, moveTarget.id));
                setConfirming(null);
              }}
            />
          )}

          <div>
            <label htmlFor="task-notes" className="label">Notes</label>
            <textarea id="task-notes" rows={7} readOnly={!canEdit} value={task.notes ?? ''} onChange={(e) => edit({ notes: e.target.value || undefined })} className="field" />
          </div>

          {confirming === 'delete' && (
            <Confirm
              danger
              message="Delete this task? This cannot be undone."
              action="Delete task"
              onCancel={() => setConfirming(null)}
              onConfirm={async () => {
                if (await removeTask(task.id)) onClose();
              }}
            />
          )}
        </div>

        {canEdit && (
          <footer className="flex shrink-0 items-center gap-2 bg-bg-inset/60 px-5 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            {task.status === 'open' ? (
              <>
                <button onClick={() => { edit({ status: 'done' }); onClose(); }} className="btn btn-primary">
                  <Icon name="check" size={16} />
                  Complete
                </button>
                <button onClick={() => edit({ status: 'cancelled' })} className="btn btn-ghost">Won’t do</button>
              </>
            ) : (
              <button onClick={() => edit({ status: 'open' })} className="btn btn-quiet">Reopen</button>
            )}
            {canRemove && (
              <button onClick={() => setConfirming('delete')} className="btn btn-danger ml-auto">Delete</button>
            )}
          </footer>
        )}
      </div>
    </Dialog>
  );
}
