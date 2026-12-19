'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { areaNoun, hasRole, type Area } from '@/lib/workspaces';
import { createArea, editArea, reorderAreas } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function AreasPage() {
  const workspace = useCurrentWorkspace()!;
  const allAreas = useStore((s) => s.directory.areas);
  const tasks = useStore((s) => s.tasks.tasks);
  const canManage = hasRole(useRole(workspace.id), 'admin');
  const href = useWorkspaceHref()(workspace);
  const noun = areaNoun(workspace.kind);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { active, archived } = useMemo(() => {
    const mine = allAreas.filter((a) => a.workspaceId === workspace.id).sort((a, b) => a.sortOrder - b.sortOrder);
    return { active: mine.filter((a) => !a.archivedAt), archived: mine.filter((a) => a.archivedAt) };
  }, [allAreas, workspace.id]);

  const openCount = (id: string) => tasks.filter((t) => t.areaId === id && t.status === 'open').length;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    if (await createArea(workspace.id, name.trim())) setName('');
    setBusy(false);
  }

  async function move(index: number, by: -1 | 1) {
    if (busy) return;
    const next = [...active];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setBusy(true);
    await reorderAreas([...next, ...archived]);
    setBusy(false);
  }

  return (
    <Page>
      <PageHeader
        title={noun.many}
        subtitle={workspace.kind === 'business' ? `How ${workspace.name} is organised` : 'The parts of life you are looking after'}
      />
      <ul className="card divide-y divide-line/60 overflow-hidden">
        {active.map((area, index) => (
          <li key={area.id} className="px-5 py-3">
            {editing === area.id ? (
              <AreaForm area={area} noun={noun.one} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex items-center gap-2">
                <Link href={`${href}/tasks?area=${area.id}`} className="group min-w-0 flex-1 py-1">
                  <span className="block truncate text-sm font-medium group-hover:text-accent">{area.name}</span>
                  <span className="block truncate text-xs text-ink-tertiary">
                    {openCount(area.id) || 'No'} open {openCount(area.id) === 1 ? 'task' : 'tasks'}
                    {area.description && ` · ${area.description}`}
                  </span>
                </Link>
                {canManage && (
                  <div className="flex shrink-0 items-center">
                    <button onClick={() => move(index, -1)} disabled={index === 0 || busy} aria-label={`Move ${area.name} up`} className="btn btn-ghost btn-icon">
                      <Icon name="up" size={15} />
                    </button>
                    <button onClick={() => move(index, 1)} disabled={index === active.length - 1 || busy} aria-label={`Move ${area.name} down`} className="btn btn-ghost btn-icon">
                      <Icon name="down" size={15} />
                    </button>
                    <button onClick={() => setEditing(area.id)} aria-label={`Edit ${area.name}`} className="btn btn-ghost">Edit</button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
        {canManage && (
          <li>
            <form onSubmit={add} className="flex items-center gap-2 px-5 py-3">
              <input
                aria-label={`New ${noun.one.toLowerCase()}`}
                placeholder={`Add a ${noun.one.toLowerCase()}`}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field"
              />
              <button type="submit" disabled={!name.trim() || busy} className="btn btn-primary">Add</button>
            </form>
          </li>
        )}
      </ul>

      {archived.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 px-1 text-ui font-semibold">Archived</h2>
          <ul className="card divide-y divide-line/60">
            {archived.map((area) => (
              <li key={area.id} className="flex min-h-12 items-center justify-between gap-3 px-5 py-1.5 text-sm text-ink-tertiary">
                <span className="truncate">{area.name}</span>
                {canManage && (
                  <button onClick={() => editArea(area.id, { archivedAt: undefined })} className="btn btn-ghost">Restore</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

function AreaForm({ area, noun, onDone }: { area: Area; noun: string; onDone: () => void }) {
  const [name, setName] = useState(area.name);
  const [description, setDescription] = useState(area.description ?? '');

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    if (await editArea(area.id, { name: name.trim(), description: description.trim() || undefined })) onDone();
  }

  return (
    <form onSubmit={save} className="space-y-3 py-1">
      <div>
        <label htmlFor="area-name" className="label">{noun} name</label>
        <input id="area-name" autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field" />
      </div>
      <div>
        <label htmlFor="area-description" className="label">What it covers (optional)</label>
        <input id="area-description" value={description} onChange={(e) => setDescription(e.target.value)} className="field" />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={!name.trim()} className="btn btn-primary">Save</button>
        <button type="button" onClick={onDone} className="btn btn-ghost">Cancel</button>
        <button
          type="button"
          title="Its tasks keep their link, and you can restore it later"
          onClick={async () => {
            if (await editArea(area.id, { archivedAt: new Date().toISOString() })) onDone();
          }}
          className="btn btn-ghost ml-auto"
        >
          <Icon name="archive" size={15} />
          Archive
        </button>
      </div>
    </form>
  );
}
