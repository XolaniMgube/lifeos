'use client';

// Field controls shared by quick add and the task panel.

import { useMemo } from 'react';
import { ESTIMATES, formatMinutes, PRIORITIES, PRIORITY_LABEL } from '@/lib/tasks';
import type { Project } from '@/lib/projects';
import { areaNoun, personName } from '@/lib/workspaces';
import { useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { useStore, type TaskPriority } from '@/store/useStore';

type Common = { id: string; disabled?: boolean };

export function PrioritySelect({ id, value, onChange, disabled }: Common & { value: TaskPriority; onChange: (p: TaskPriority) => void }) {
  return (
    <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as TaskPriority)} className="field">
      {PRIORITIES.map((p) => (
        <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
      ))}
    </select>
  );
}

export function EstimateSelect({ id, value, onChange, disabled }: Common & { value?: number; onChange: (minutes: number | undefined) => void }) {
  const options = value && !ESTIMATES.includes(value) ? [...ESTIMATES, value].sort((a, b) => a - b) : ESTIMATES;
  return (
    <select id={id} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(Number(e.target.value) || undefined)} className="field">
      <option value="">Not set</option>
      {options.map((minutes) => (
        <option key={minutes} value={minutes}>{formatMinutes(minutes)}</option>
      ))}
    </select>
  );
}

export function WorkspaceSelect({ id, value, onChange, disabled }: Common & { value: string; onChange: (id: string) => void }) {
  const writable = useWritableWorkspaces();
  const current = useStore((s) => s.directory.workspaces.find((w) => w.id === value));
  const options = current && !writable.some((w) => w.id === value) ? [current, ...writable] : writable;
  return (
    <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="field">
      {options.map((w) => (
        <option key={w.id} value={w.id}>{w.name}</option>
      ))}
    </select>
  );
}

export function AreaSelect({
  id,
  workspaceId,
  value,
  onChange,
  disabled,
}: Common & { workspaceId: string; value?: string; onChange: (id: string | undefined) => void }) {
  const areas = useStore((s) => s.directory.areas);
  // An archived area stays selectable only where it is already in use.
  const options = useMemo(
    () =>
      areas
        .filter((a) => a.workspaceId === workspaceId && (!a.archivedAt || a.id === value))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [areas, workspaceId, value]
  );
  return (
    <select id={id} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || undefined)} className="field">
      <option value="">None</option>
      {options.map((a) => (
        <option key={a.id} value={a.id}>{a.name}</option>
      ))}
    </select>
  );
}

/** Projects that can still take work, plus the one already chosen. */
export function useProjectOptions(workspaceId: string, value?: string): Project[] {
  const projects = useStore((s) => s.directory.projects);
  return useMemo(
    () =>
      projects
        .filter((p) => p.workspaceId === workspaceId && (p.status !== 'dropped' || p.id === value))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [projects, workspaceId, value]
  );
}

export function ProjectSelect({
  id,
  options,
  value,
  onChange,
  disabled,
}: Common & { options: Project[]; value?: string; onChange: (id: string | undefined) => void }) {
  return (
    <select id={id} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || undefined)} className="field">
      <option value="">None</option>
      {options.map((p) => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </select>
  );
}

export function useAreaLabel(workspaceId: string): string {
  const kind = useStore((s) => s.directory.workspaces.find((w) => w.id === workspaceId)?.kind ?? 'personal');
  return areaNoun(kind).one;
}

/** Nothing to choose until a workspace has a second member. */
export function useAssignable(workspaceId: string) {
  const members = useStore((s) => s.directory.members);
  const profiles = useStore((s) => s.directory.profiles);
  return useMemo(() => {
    const people = members
      .filter((m) => m.workspaceId === workspaceId && m.role !== 'viewer')
      .map((m) => ({ id: m.userId, name: personName(profiles.find((p) => p.id === m.userId)) }));
    return people.length > 1 ? people : [];
  }, [members, profiles, workspaceId]);
}

export function AssigneeSelect({
  id,
  people,
  value,
  onChange,
  disabled,
}: Common & { people: { id: string; name: string }[]; value?: string; onChange: (id: string | undefined) => void }) {
  return (
    <select id={id} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || undefined)} className="field">
      <option value="">Unassigned</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </select>
  );
}
