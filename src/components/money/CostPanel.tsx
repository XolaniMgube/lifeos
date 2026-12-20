'use client';

import { useState } from 'react';
import { ChoiceField, MoneyField, NotesField, TextField } from '@/components/projects/Fields';
import { BILLING_LABEL, formatMoney, monthlyCost, type RunningCost } from '@/lib/money';
import type { Workspace } from '@/lib/workspaces';
import { removeCost, saveCost } from '@/store/actions';
import { useStore } from '@/store/useStore';
import { EditPanel } from '@/components/ui/EditPanel';

const AMOUNT_LABEL = { monthly: 'Cost a month (R)', annual: 'Cost a year (R)', usage: 'Usual cost a month (R)' };

export function CostPanel({ cost, workspace, onClose }: { cost: Partial<RunningCost>; workspace: Workspace; onClose: () => void }) {
  const userId = useStore((s) => s.userId)!;
  const costs = useStore((s) => s.directory.costs).filter((c) => c.workspaceId === workspace.id);
  const [draft, setDraft] = useState(cost);
  const edit = (patch: Partial<RunningCost>) => setDraft((d) => ({ ...d, ...patch }));
  const billing = draft.billing ?? 'monthly';
  const next: RunningCost = {
    id: crypto.randomUUID(),
    workspaceId: workspace.id,
    userId,
    ...draft,
    name: draft.name?.trim() ?? '',
    billing,
    amount: billing === 'free' ? 0 : (draft.amount ?? 0),
  };
  const { id } = cost;

  return (
    <EditPanel
      title={id ? 'Running cost' : 'Add a running cost'}
      noun="cost"
      dirty={draft !== cost}
      onClose={onClose}
      onDelete={id ? () => removeCost(id) : undefined}
      onSave={() => saveCost(next)}
    >
      <TextField label="Name" required value={draft.name} onChange={(name) => edit({ name })} />
      <TextField
        label="Used for"
        suggestions={[...new Set(costs.map((c) => c.category).filter((c): c is string => Boolean(c)))].sort()}
        value={draft.category}
        onChange={(category) => edit({ category })}
      />
      <div className="grid grid-cols-2 gap-3">
        <ChoiceField label="Billed" options={BILLING_LABEL} value={billing} onChange={(b) => edit({ billing: b })} />
        {billing !== 'free' && (
          <MoneyField label={AMOUNT_LABEL[billing]} required value={draft.amount} onChange={(amount) => edit({ amount })} />
        )}
      </div>
      {billing === 'annual' && next.amount > 0 && (
        <p className="!mt-1.5 text-xs text-ink-tertiary">About {formatMoney(Math.round(monthlyCost(next)), workspace.currency)} a month.</p>
      )}
      <NotesField label="Notes" rows={4} value={draft.notes} onChange={(notes) => edit({ notes })} />
    </EditPanel>
  );
}
