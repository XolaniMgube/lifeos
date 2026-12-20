'use client';

import { useState } from 'react';
import { ChoiceField, MoneyField, NotesField, TextField } from '@/components/projects/Fields';
import { WorkspaceSelect } from '@/components/tasks/TaskFields';
import { EditPanel } from '@/components/ui/EditPanel';
import { useRole, useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { ACTIVE_LIMIT, GOAL_STATUS_LABEL, MONEY, type Goal } from '@/lib/goals';
import { hasRole } from '@/lib/workspaces';
import { removeGoal, saveGoal } from '@/store/actions';
import { useStore } from '@/store/useStore';

type Measure = 'none' | 'number' | 'money';
const MEASURE_LABEL: Record<Measure, string> = { none: 'Not by a number', number: 'A number, such as books', money: 'Money saved' };

export function GoalPanel({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const userId = useStore((s) => s.userId)!;
  const goals = useStore((s) => s.directory.goals);
  const writable = useWritableWorkspaces();
  const isFull = (workspaceId: string) => goals.filter((g) => g.workspaceId === workspaceId && g.status === 'active' && g.id !== goal?.id).length >= ACTIVE_LIMIT;
  const statusIn = (workspaceId: string) => (isFull(workspaceId) ? 'paused' : 'active');
  const [initial] = useState<Goal>(() => {
    const workspaceId = writable[0]?.id ?? '';
    return goal ?? { id: crypto.randomUUID(), userId, workspaceId, title: '', status: statusIn(workspaceId), createdAt: new Date().toISOString() };
  });
  const [draft, setDraft] = useState(initial);
  const edit = (patch: Partial<Goal>) => setDraft((d) => ({ ...d, ...patch }));
  const [measure, setMeasure] = useState<Measure>(initial.metricLabel === MONEY ? 'money' : initial.metricLabel ? 'number' : 'none');
  const role = useRole(initial.workspaceId);
  // Same rule as the database: its author, or an administrator.
  const canRemove = goal && hasRole(role, 'member') && (goal.userId === userId || hasRole(role, 'admin'));

  return (
    <EditPanel
      title={goal ? 'Goal' : 'New goal'}
      noun="goal"
      dirty={draft !== initial}
      onClose={onClose}
      onDelete={canRemove ? () => removeGoal(goal.id) : undefined}
      onSave={() => saveGoal({ ...draft, title: draft.title.trim() })}
    >
      <TextField label="Goal" required value={draft.title} onChange={(title) => edit({ title: (title ?? '').slice(0, 200) })} />
      {!goal && (
        <div>
          <label htmlFor="goal-ws" className="label">Workspace</label>
          <WorkspaceSelect id="goal-ws" value={draft.workspaceId} onChange={(workspaceId) => edit({ workspaceId, status: statusIn(workspaceId) })} />
        </div>
      )}
      <NotesField label="Why it matters to you" rows={2} value={draft.why} onChange={(why) => edit({ why })} />
      <TextField label="By when" type="date" value={draft.targetDate} onChange={(targetDate) => edit({ targetDate })} />
      <ChoiceField
        label="Measure it by"
        value={measure}
        options={MEASURE_LABEL}
        onChange={(next) => {
          setMeasure(next!);
          edit({ metricLabel: next === 'money' ? MONEY : undefined, ...(next === 'none' && { currentValue: undefined, targetValue: undefined }) });
        }}
      />
      {measure === 'number' && <TextField label="What you count" required placeholder="books" value={draft.metricLabel} onChange={(metricLabel) => edit({ metricLabel })} />}
      {measure !== 'none' && (
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label={measure === 'money' ? 'Saved so far' : 'So far'} problem="Enter a number" value={draft.currentValue} onChange={(currentValue) => edit({ currentValue })} />
          <MoneyField label="Target" problem="Enter a number" value={draft.targetValue} onChange={(targetValue) => edit({ targetValue: targetValue || undefined })} />
        </div>
      )}
      <div>
        <ChoiceField label="Status" value={draft.status} options={GOAL_STATUS_LABEL} onChange={(status) => edit({ status })} />
        {isFull(draft.workspaceId) && (draft.status === 'active' || !goal) && (
          <p role="status" className="mt-2 text-xs text-ink-tertiary">There are already {ACTIVE_LIMIT} active goals in this workspace. “Later” keeps this one without splitting your attention.</p>
        )}
      </div>
    </EditPanel>
  );
}
