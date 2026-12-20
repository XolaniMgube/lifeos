'use client';

import { useState } from 'react';
import { SaveIndicator } from '@/components/SaveIndicator';
import { Dialog } from '@/components/ui/Dialog';
import { useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { localDate } from '@/lib/dates';
import { createTask } from '@/store/actions';
import type { TaskPriority } from '@/store/useStore';
import type { QuickAddDefaults } from '@/store/useUi';
import { AreaSelect, AssigneeSelect, EstimateSelect, PrioritySelect, ProjectSelect, useAreaLabel, useAssignable, useProjectOptions, WorkspaceSelect } from './TaskFields';

/** Only a title is required. Everything else has a default or sits under "More". */
export function QuickAdd({ defaults, onClose }: { defaults: QuickAddDefaults; onClose: () => void }) {
  const writable = useWritableWorkspaces();
  const [title, setTitle] = useState(defaults.title ?? '');
  const [workspaceId, setWorkspaceId] = useState(
    () => (writable.find((w) => w.id === defaults.workspaceId) ?? writable[0])?.id ?? ''
  );
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [areaId, setAreaId] = useState<string>();
  const [projectId, setProjectId] = useState<string>();
  const [assigneeId, setAssigneeId] = useState<string>();
  const [estimateMinutes, setEstimate] = useState<number>();
  const [notes, setNotes] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const areaLabel = useAreaLabel(workspaceId);
  const people = useAssignable(workspaceId);
  const projects = useProjectOptions(workspaceId);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !workspaceId || busy) return;
    setBusy(true);
    const saved = await createTask({
      title: title.trim(),
      workspaceId,
      priority,
      dueDate: dueDate || undefined,
      areaId,
      ...(projectId && { projectId }),
      assigneeId,
      ...(estimateMinutes && { estimateMinutes }),
      notes: notes.trim() || undefined,
    });
    setBusy(false);
    if (saved) onClose();
  }

  return (
    <Dialog label="New task" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="space-y-4 p-5">
          <input
            autoFocus
            aria-label="Task title"
            placeholder="What needs to be done?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-transparent text-lg font-medium outline-none placeholder:text-ink-faint focus-visible:outline-none"
          />
          <div className="flex flex-wrap items-center gap-1">
            {[
              ['Today', localDate()],
              ['Tomorrow', localDate(1)],
            ].map(([label, date]) => (
              <button
                key={label}
                type="button"
                aria-pressed={dueDate === date}
                onClick={() => setDueDate(dueDate === date ? '' : date)}
                className="chip"
              >
                {label}
              </button>
            ))}
            <input type="date" aria-label="Due date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="field !w-auto text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="qa-ws" className="label">Workspace</label>
              <WorkspaceSelect
                id="qa-ws"
                value={workspaceId}
                onChange={(id) => {
                  setWorkspaceId(id);
                  setAreaId(undefined);
                  setProjectId(undefined);
                  setAssigneeId(undefined);
                }}
              />
            </div>
            <div>
              <label htmlFor="qa-priority" className="label">Priority</label>
              <PrioritySelect id="qa-priority" value={priority} onChange={setPriority} />
            </div>
          </div>
          <div className={`grid gap-3 ${projects.length > 0 ? 'grid-cols-2' : ''}`}>
            <div>
              <label htmlFor="qa-estimate" className="label">Time needed</label>
              <EstimateSelect id="qa-estimate" value={estimateMinutes} onChange={setEstimate} />
            </div>
            {projects.length > 0 && (
              <div>
                <label htmlFor="qa-project" className="label">Project</label>
                <ProjectSelect id="qa-project" options={projects} value={projectId} onChange={setProjectId} />
              </div>
            )}
          </div>
          {more ? (
            <div className="space-y-3">
              <div className={`grid gap-3 ${people.length ? 'sm:grid-cols-2' : ''}`}>
                <div>
                  <label htmlFor="qa-area" className="label">{areaLabel}</label>
                  <AreaSelect id="qa-area" workspaceId={workspaceId} value={areaId} onChange={setAreaId} />
                </div>
                {people.length > 0 && (
                  <div>
                    <label htmlFor="qa-assignee" className="label">Assignee</label>
                    <AssigneeSelect id="qa-assignee" people={people} value={assigneeId} onChange={setAssigneeId} />
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="qa-notes" className="label">Notes</label>
                <textarea id="qa-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="field" />
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setMore(true)} className="text-xs font-medium text-ink-tertiary hover:text-ink-primary">
              Add {areaLabel.toLowerCase()} or notes
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 bg-bg-inset/60 px-5 py-3">
          <SaveIndicator inline />
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost">Cancel</button>
            <button type="submit" disabled={!title.trim() || !workspaceId || busy} className="btn btn-primary">Add task</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
