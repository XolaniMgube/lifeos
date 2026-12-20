'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useCurrentWorkspace, useWorkspaceHref, useWorkspaces } from '@/hooks/useWorkspaces';
import { compareTasks } from '@/lib/tasks';
import { useStore } from '@/store/useStore';
import { useUi } from '@/store/useUi';
import { GLOBAL_NAV, workspaceNav } from './nav';

type Result = { key: string; icon: IconName; label: string; hint?: string; run: () => void };

/** Search across every page, record and task, plus one-step task creation. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const tasks = useStore((s) => s.tasks.tasks);
  const projects = useStore((s) => s.directory.projects);
  const clients = useStore((s) => s.directory.clients);
  const leads = useStore((s) => s.directory.leads);
  const documents = useStore((s) => s.directory.documents);
  const workspaces = useWorkspaces();
  const current = useCurrentWorkspace();
  const href = useWorkspaceHref();
  const openTask = useUi((s) => s.openTask);
  const setQuickAdd = useUi((s) => s.setQuickAdd);
  const setOpenEvent = useUi((s) => s.setOpenEvent);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const q = query.trim().toLowerCase();

  const pages = useMemo<Result[]>(() => {
    const go = (path: string) => () => router.push(path);
    return [
      ...GLOBAL_NAV.map((n) => ({ key: n.href, icon: n.icon, label: n.label, run: go(n.href) })),
      ...workspaces.flatMap((w) =>
        workspaceNav(w, href(w)).map((n) => ({
          key: n.href,
          icon: n.icon,
          label: n.label === 'Overview' ? w.name : `${w.name}: ${n.label}`,
          run: go(n.href),
        }))
      ),
      { key: '/settings', icon: 'settings', label: 'Account settings', run: go('/settings') },
    ];
  }, [workspaces, href, router]);

  const results: Result[] = useMemo(() => {
    const names = new Map(workspaces.map((w) => [w.id, w.name]));
    const records = (list: { id: string; name: string; workspaceId: string; body?: string }[], path: string, icon: IconName, noun: string) =>
      list
        .filter((r) => q && `${r.name} ${r.body ?? ''}`.toLowerCase().includes(q))
        .flatMap((r) => workspaces.filter((w) => w.id === r.workspaceId).map((w) => ({ ...r, url: href(w, `/${path}/${r.id}`) })))
        .slice(0, 5)
        .map((r) => ({ key: r.id, icon, label: r.name, hint: `${noun} · ${names.get(r.workspaceId)}`, run: () => router.push(r.url) }));
    const matches = q
      ? tasks
          .filter((t) => names.has(t.workspaceId) && `${t.title} ${t.notes ?? ''}`.toLowerCase().includes(q))
          .sort((a, b) => Number(a.status !== 'open') - Number(b.status !== 'open') || compareTasks(a, b))
          .slice(0, 8)
      : [];
    return [
      ...records(projects, 'projects', 'projects', 'Project'),
      ...records(clients, 'clients', 'clients', 'Client'),
      ...records(leads, 'leads', 'leads', 'Lead'),
      ...records(documents, 'documents', 'documents', 'Document'),
      ...matches.map((t) => ({
        key: t.id,
        icon: (t.status === 'open' ? 'tasks' : 'check') as IconName,
        label: t.title,
        hint: `${names.get(t.workspaceId)}${t.status === 'done' ? ' · done' : t.status === 'cancelled' ? ' · not doing' : ''}`,
        run: () => openTask(t.id),
      })),
      ...pages.filter((p) => !q || p.label.toLowerCase().includes(q)).slice(0, q ? 6 : 20),
      {
        key: 'create',
        icon: 'plus' as const,
        label: q ? `New task: “${query.trim()}”` : 'New task',
        run: () => setQuickAdd({ title: query.trim(), workspaceId: current?.id }),
      },
      {
        key: 'create-event',
        icon: 'calendar' as const,
        label: q ? `New meeting or blocked time: “${query.trim()}”` : 'New meeting or blocked time',
        run: () => setOpenEvent({ title: query.trim() || undefined, workspaceId: current?.id }),
      },
    ];
  }, [q, query, tasks, projects, clients, leads, documents, workspaces, pages, href, router, openTask, setQuickAdd, setOpenEvent, current?.id]);

  function choose(result: Result) {
    onClose();
    result.run();
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      setActive(next);
      document.getElementById(`palette-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  }

  return (
    <Dialog label="Search" onClose={onClose}>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Icon name="search" size={17} className="text-ink-tertiary" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={`palette-${active}`}
          aria-label="Search everything"
          placeholder="Search everything"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-ink-faint focus-visible:outline-none"
        />
      </div>
      <ul id="palette-results" role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-1.5">
        {results.map((result, index) => (
          <li
            key={result.key}
            id={`palette-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseMove={() => setActive(index)}
            onClick={() => choose(result)}
            className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-sm ${
              index === active ? 'bg-bg-inset text-ink-primary' : 'text-ink-secondary'
            }`}
          >
            <Icon name={result.icon} size={16} className="text-ink-tertiary" />
            <span className="min-w-0 flex-1 truncate">{result.label}</span>
            {result.hint && <span className="shrink-0 text-xs text-ink-tertiary">{result.hint}</span>}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
