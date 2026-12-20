'use client';

import { useState } from 'react';
import { ChoiceField, TextField } from '@/components/projects/Fields';
import { EditPanel } from '@/components/ui/EditPanel';
import { DAY_NAMES, EVERY_DAY, PART_LABEL, scheduleLabel, WEEKDAYS, type Routine } from '@/lib/routines';
import { removeRoutine, saveRoutine } from '@/store/actions';
import { useStore } from '@/store/useStore';

type Often = 'every' | 'weekdays' | 'chosen' | 'times';
const OFTEN_LABEL: Record<Often, string> = { every: 'Every day', weekdays: 'Weekdays', chosen: 'On chosen days', times: 'A number of times a week' };

export function RoutinePanel({ routine, onClose }: { routine?: Routine; onClose: () => void }) {
  const userId = useStore((s) => s.userId)!;
  const [initial] = useState<Routine>(() => routine ?? { id: crypto.randomUUID(), userId, name: '', part: 'morning', days: EVERY_DAY });
  const [draft, setDraft] = useState(initial);
  const edit = (patch: Partial<Routine>) => setDraft((d) => ({ ...d, ...patch }));
  const [often, setOften] = useState<Often>(() => {
    const label = scheduleLabel(initial);
    return initial.timesPerWeek ? 'times' : label === 'Every day' ? 'every' : label === 'Weekdays' ? 'weekdays' : 'chosen';
  });
  // The database only accepts a link to a goal of one's own.
  const goals = useStore((s) => s.directory.goals).filter((g) => g.userId === userId && (g.id === draft.goalId || g.status === 'active' || g.status === 'paused'));

  function chooseOften(next: Often) {
    setOften(next);
    edit({
      timesPerWeek: next === 'times' ? draft.timesPerWeek ?? 3 : undefined,
      days: next === 'weekdays' ? WEEKDAYS : next === 'chosen' && draft.days.length ? draft.days : EVERY_DAY,
    });
  }

  return (
    <EditPanel
      title={routine ? routine.name : 'New routine'}
      noun="routine"
      dirty={draft !== initial}
      onClose={onClose}
      onDelete={routine && (() => removeRoutine(routine.id))}
      onSave={async () => draft.days.length > 0 && saveRoutine({ ...draft, name: draft.name.trim() })}
    >
      <TextField label="What" required value={draft.name} onChange={(name) => edit({ name: (name ?? '').slice(0, 100) })} />
      <ChoiceField label="Time of day" value={draft.part} options={PART_LABEL} onChange={(part) => edit({ part })} />
      <ChoiceField label="How often" value={often} options={OFTEN_LABEL} onChange={(next) => chooseOften(next!)} />
      {often === 'times' && (
        <div role="group" aria-label="Times a week" className="flex flex-wrap gap-1">
          {[1, 2, 3, 4, 5, 6].map((times) => (
            <button key={times} type="button" aria-pressed={draft.timesPerWeek === times} onClick={() => edit({ timesPerWeek: times })} className="chip min-w-10 justify-center">{times}</button>
          ))}
        </div>
      )}
      {often === 'chosen' && (
        <div>
          <div role="group" aria-label="Days" className="flex flex-wrap gap-1">
            {DAY_NAMES.map((name, i) => {
              const on = draft.days.includes(i + 1);
              return (
                <button key={name} type="button" aria-pressed={on} aria-label={name} onClick={() => edit({ days: on ? draft.days.filter((d) => d !== i + 1) : [...draft.days, i + 1].sort() })} className="chip">
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
          {draft.days.length === 0 && <p role="alert" className="mt-2 text-xs text-danger">Choose at least one day.</p>}
        </div>
      )}
      {goals.length > 0 && (
        <ChoiceField
          label="Helps with a goal"
          empty="None"
          value={draft.goalId}
          options={Object.fromEntries(goals.map((g) => [g.id, g.title]))}
          onChange={(goalId) => edit({ goalId })}
        />
      )}
      {routine && (
        <label className="flex min-h-11 items-center gap-3 text-ui text-ink-secondary md:min-h-9">
          <input type="checkbox" checked={Boolean(draft.pausedAt)} onChange={(e) => edit({ pausedAt: e.target.checked ? new Date().toISOString() : undefined })} className="h-4 w-4 accent-accent" />
          Pause it for now. The days you did it are kept.
        </label>
      )}
    </EditPanel>
  );
}
