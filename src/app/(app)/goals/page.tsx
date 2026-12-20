'use client';

import { useState } from 'react';
import { GoalCard } from '@/components/goals/GoalCard';
import { GoalPanel } from '@/components/goals/GoalPanel';
import { RoutineCard } from '@/components/routines/RoutineCard';
import { RoutinePanel } from '@/components/routines/RoutinePanel';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { WorkspaceLabel } from '@/components/workspace/WorkspaceMark';
import { useToday } from '@/hooks/useToday';
import { useWorkspaces } from '@/hooks/useWorkspaces';
import { GOAL_STATUS_LABEL, progressOf, type Goal } from '@/lib/goals';
import { scheduleLabel, sortRoutines, type Routine } from '@/lib/routines';
import { useStore } from '@/store/useStore';

/** `id` is missing for something new. */
type Open = { kind: 'goal' | 'routine'; id?: string };

export default function GoalsPage() {
  const today = useToday();
  const workspaces = useWorkspaces();
  const allGoals = useStore((s) => s.directory.goals);
  const routines = sortRoutines(useStore((s) => s.directory.routines));
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  const goals = allGoals.filter((g) => workspaces.some((w) => w.id === g.workspaceId));
  const active = workspaces.map((workspace) => ({ workspace, goals: goals.filter((g) => g.workspaceId === workspace.id && g.status === 'active') })).filter((group) => group.goals.length);
  const running = routines.filter((r) => !r.pausedAt);
  const paused = routines.filter((r) => r.pausedAt);

  return (
    <Page wide>
      <PageHeader title="Goals and routines" subtitle="What you are working towards, and what you do regularly" />

      <SectionTitle title="Goals" action="New goal" onAdd={() => setOpen({ kind: 'goal' })} />
      {active.length === 0 && (
        <div className="card"><Empty title="No active goals.">Start with the one that would change the most.</Empty></div>
      )}
      {active.map(({ workspace, goals }) => (
        <section key={workspace.id} aria-label={`${workspace.name} goals`} className="mb-5">
          <p className="mb-2 text-xs font-medium text-ink-secondary"><WorkspaceLabel workspace={workspace} /></p>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
            {goals.map((g) => <GoalCard key={g.id} goal={g} today={today} onEdit={() => setOpen({ kind: 'goal', id: g.id })} />)}
          </ul>
        </section>
      ))}
      <GoalRows title="Later" goals={goals.filter((g) => g.status === 'paused')} onOpen={(id) => setOpen({ kind: 'goal', id })} />
      <GoalRows title="Finished" goals={goals.filter((g) => g.status === 'done' || g.status === 'dropped')} onOpen={(id) => setOpen({ kind: 'goal', id })} />

      <div className="mt-9">
        <SectionTitle title="Routines" action="New routine" onAdd={() => setOpen({ kind: 'routine' })} />
      </div>
      {running.length === 0 ? (
        <div className="card"><Empty title="No routines yet.">What you add here is ready to tick off on My Day. Only you can see it.</Empty></div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {running.map((r) => <RoutineCard key={r.id} routine={r} today={today} onEdit={() => setOpen({ kind: 'routine', id: r.id })} />)}
        </ul>
      )}
      {paused.length > 0 && (
        <Rows title="Paused routines" items={paused.map((r: Routine) => ({ id: r.id, name: r.name, detail: scheduleLabel(r) }))} onOpen={(id) => setOpen({ kind: 'routine', id })} />
      )}

      {open?.kind === 'goal' && <GoalPanel goal={allGoals.find((g) => g.id === open.id)} onClose={close} />}
      {open?.kind === 'routine' && <RoutinePanel routine={routines.find((r) => r.id === open.id)} onClose={close} />}
    </Page>
  );
}

function SectionTitle({ title, action, onAdd }: { title: string; action: string; onAdd: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="display-font text-lg">{title}</h2>
      <button onClick={onAdd} className="btn btn-quiet"><Icon name="plus" size={15} />{action}</button>
    </div>
  );
}

function GoalRows({ title, goals, onOpen }: { title: string; goals: Goal[]; onOpen: (id: string) => void }) {
  if (!goals.length) return null;
  return <Rows title={title} items={goals.map((g) => ({ id: g.id, name: g.title, detail: g.status === 'dropped' ? GOAL_STATUS_LABEL.dropped : progressOf(g)?.text }))} onOpen={onOpen} />;
}

function Rows({ title, items, onOpen }: { title: string; items: { id: string; name: string; detail?: string }[]; onOpen: (id: string) => void }) {
  return (
    <section className="card mt-4 overflow-hidden">
      <h3 className="section-title px-4 pb-2.5 pt-3.5">{title}<span className="count ml-2">{items.length}</span></h3>
      <ul className="divide-y divide-line/60 border-t border-line/60">
        {items.map((item) => (
          <li key={item.id}>
            <button onClick={() => onOpen(item.id)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left text-ui transition-colors duration-150 hover:bg-bg-raised">
              <span className="truncate">{item.name}</span>
              {item.detail && <span className="shrink-0 text-xs text-ink-tertiary">{item.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
