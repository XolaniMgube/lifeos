'use client';

import { useState } from 'react';
import { NotesField, TextField } from '@/components/projects/Fields';
import { WorkspaceSelect } from '@/components/tasks/TaskFields';
import { EditPanel } from '@/components/ui/EditPanel';
import { useMyEvents, useRole, useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { freeSlot, KIND_LABEL, lengthOf, overlapping, timeRange, toMinutes, toTime, type CalendarEvent, type EventKind } from '@/lib/calendar';
import { localDate } from '@/lib/dates';
import { compareTasks, formatMinutes, isMine } from '@/lib/tasks';
import { hasRole } from '@/lib/workspaces';
import { removeEvent, saveEvent } from '@/store/actions';
import { useStore } from '@/store/useStore';

const LENGTHS = [30, 60, 90, 120, 180];

/** Adds or changes a meeting or a block of time. Missing details get a sensible start. */
export function EventPanel({ event, onClose }: { event: Partial<CalendarEvent>; onClose: () => void }) {
  const userId = useStore((s) => s.userId)!;
  const tasks = useStore((s) => s.tasks.tasks);
  const writable = useWritableWorkspaces();
  const events = useMyEvents();
  const [initial] = useState<CalendarEvent>(() => {
    const date = event.date ?? localDate();
    const minutes = tasks.find((t) => t.id === event.taskId)?.estimateMinutes ?? 60;
    return {
      id: crypto.randomUUID(),
      userId,
      kind: 'meeting',
      title: '',
      ...freeSlot(events, date, minutes),
      ...event,
      date,
      workspaceId: event.workspaceId ?? writable[0]?.id ?? '',
    };
  });
  const [draft, setDraft] = useState(initial);
  const edit = (patch: Partial<CalendarEvent>) => setDraft((d) => ({ ...d, ...patch }));
  const isNew = !event.id;
  const role = useRole(initial.workspaceId);
  const canEdit = isNew || (hasRole(role, 'member') && (initial.userId === userId || hasRole(role, 'admin')));

  const backwards = draft.endsAt <= draft.startsAt;
  const clashes = backwards ? [] : overlapping(draft, events);
  const choices = tasks
    .filter((t) => t.workspaceId === draft.workspaceId && ((t.status === 'open' && isMine(t, userId)) || t.id === draft.taskId))
    .sort(compareTasks);
  const noun = draft.kind === 'meeting' ? 'meeting' : 'time block';

  return (
    <EditPanel
      title={isNew ? 'Add to calendar' : KIND_LABEL[initial.kind]}
      noun={noun}
      dirty={draft !== initial}
      onClose={onClose}
      onDelete={!isNew && canEdit ? () => removeEvent(initial.id) : undefined}
      onSave={async () => canEdit && !backwards && saveEvent({ ...draft, title: draft.title.trim(), ...(draft.kind === 'meeting' ? { taskId: undefined } : { place: undefined }) })}
    >
      <div role="group" aria-label="Type" className="segmented">
        {(Object.keys(KIND_LABEL) as EventKind[]).map((kind) => (
          <button key={kind} type="button" aria-pressed={draft.kind === kind} onClick={() => edit({ kind })}>{KIND_LABEL[kind]}</button>
        ))}
      </div>
      <TextField
        label={draft.kind === 'meeting' ? 'Meeting about' : 'What you will work on'}
        required
        value={draft.title}
        onChange={(title) => edit({ title: (title ?? '').slice(0, 200) })}
      />
      <TextField label="Date" type="date" required value={draft.date} onChange={(date) => edit({ date: date ?? '' })} />
      <div>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Starts"
            type="time"
            required
            value={draft.startsAt}
            // The length stays the same when only the start moves.
            onChange={(startsAt = '') => edit({ startsAt, ...(startsAt && draft.startsAt && !backwards && { endsAt: toTime(toMinutes(startsAt) + lengthOf(draft)) }) })}
          />
          <TextField label="Ends" type="time" required value={draft.endsAt} onChange={(endsAt) => edit({ endsAt: endsAt ?? '' })} />
        </div>
        <div role="group" aria-label="Length" className="mt-2 flex flex-wrap gap-1">
          {LENGTHS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              aria-pressed={!backwards && lengthOf(draft) === minutes}
              disabled={!draft.startsAt}
              onClick={() => edit({ endsAt: toTime(toMinutes(draft.startsAt) + minutes) })}
              className="chip"
            >
              {formatMinutes(minutes)}
            </button>
          ))}
        </div>
        {backwards && draft.startsAt && draft.endsAt && <p role="alert" className="mt-2 text-xs text-danger">It has to end after it starts, on the same day.</p>}
        {clashes.length > 0 && (
          <p role="status" className="mt-2 text-xs text-warn">
            At the same time as {clashes.map((e) => `${e.title} (${timeRange(e)})`).join(', ')}. You can still save it.
          </p>
        )}
      </div>
      <div>
        <label htmlFor="event-ws" className="label">Workspace</label>
        <WorkspaceSelect id="event-ws" value={draft.workspaceId} onChange={(workspaceId) => edit({ workspaceId, taskId: undefined })} />
      </div>
      {draft.kind === 'meeting' ? (
        <TextField label="Where, or a link" value={draft.place} onChange={(place) => edit({ place })} />
      ) : (
        <div>
          <label htmlFor="event-task" className="label">For a task</label>
          <select
            id="event-task"
            value={draft.taskId ?? ''}
            onChange={(e) => {
              const task = choices.find((t) => t.id === e.target.value);
              edit({ taskId: task?.id, ...(task && !draft.title.trim() && { title: task.title }) });
            }}
            className="field"
          >
            <option value="">None</option>
            {choices.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </div>
      )}
      <NotesField label="Notes" rows={4} value={draft.notes} onChange={(notes) => edit({ notes })} />
    </EditPanel>
  );
}
