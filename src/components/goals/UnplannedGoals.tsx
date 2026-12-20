'use client';

import Link from 'next/link';
import { useWorkspaces } from '@/hooks/useWorkspaces';
import { withoutPlan } from '@/lib/goals';
import { weekdayOf } from '@/lib/routines';
import { useStore } from '@/store/useStore';

/** On Mondays only: goals that nothing is planned for. */
export function UnplannedGoals({ today, workspaceId }: { today: string; workspaceId: string | null }) {
  const workspaces = useWorkspaces();
  const userId = useStore((s) => s.userId);
  const goals = withoutPlan(
    useStore((s) => s.directory.goals).filter((g) => g.userId === userId && workspaces.some((w) => w.id === g.workspaceId && (!workspaceId || w.id === workspaceId))),
    useStore((s) => s.tasks.tasks),
    useStore((s) => s.directory.routines)
  );
  if (weekdayOf(today) !== 1 || !goals.length) return null;
  return (
    <section className="card p-4">
      <h2 className="section-title">Goals without a next step</h2>
      <ul className="mt-1.5 space-y-1 text-ui text-ink-secondary">
        {goals.map((g) => <li key={g.id} className="truncate">{g.title}</li>)}
      </ul>
      <Link href="/goals" className="btn btn-quiet mt-3">Plan one step</Link>
    </section>
  );
}
