'use client';

import { useState } from 'react';
import { ChoiceField, MoneyField, NotesField, TextField } from '@/components/projects/Fields';
import { localDate } from '@/lib/dates';
import { PAID_INTO_LABEL, TAX_LABEL, taxYearLabel, taxYearOf, type Payment } from '@/lib/money';
import type { Workspace } from '@/lib/workspaces';
import { removePayment, savePayment } from '@/store/actions';
import { useStore } from '@/store/useStore';
import { EditPanel } from '@/components/ui/EditPanel';

/** What is being edited: a saved payment, or the start of a new one. */
export type PaymentDraft = Partial<Payment>;

export function PaymentPanel({ payment, workspace, onClose }: { payment: PaymentDraft; workspace: Workspace; onClose: () => void }) {
  const userId = useStore((s) => s.userId)!;
  const projects = useStore((s) => s.directory.projects).filter((p) => p.workspaceId === workspace.id);
  const [draft, setDraft] = useState(payment);
  const edit = (patch: PaymentDraft) => setDraft((d) => ({ ...d, ...patch }));
  const { id } = payment;

  return (
    <EditPanel
      title={id ? 'Payment' : 'Record a payment'}
      noun="payment"
      dirty={draft !== payment}
      onClose={onClose}
      onDelete={id ? () => removePayment(id) : undefined}
      onSave={() =>
        savePayment({
          id: crypto.randomUUID(),
          workspaceId: workspace.id,
          userId,
          invoiceIssued: false,
          proofOnFile: false,
          ...draft,
          amount: draft.amount!, // required by the form
        })
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <MoneyField label="Amount received (R)" required value={draft.amount} onChange={(amount) => edit({ amount })} />
        <TextField label="Date received" type="date" max={localDate()} value={draft.receivedOn} onChange={(receivedOn) => edit({ receivedOn })} />
      </div>
      <p className="!mt-1.5 text-xs text-ink-tertiary">
        What actually landed, after any referral cut.
        {draft.receivedOn && ` Tax year ${taxYearLabel(taxYearOf(draft.receivedOn))}.`}
      </p>
      <ChoiceField
        label="Project"
        empty="None"
        options={Object.fromEntries(projects.map((p) => [p.id, p.name])) as Record<string, string>}
        value={draft.projectId}
        onChange={(projectId) => edit({ projectId })}
      />
      <TextField label="Reference" placeholder="Invoice number or a short description" value={draft.reference} onChange={(reference) => edit({ reference })} />
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
        <ChoiceField label="Paid into" empty="Not sure yet" options={PAID_INTO_LABEL} value={draft.paidInto} onChange={(paidInto) => edit({ paidInto })} />
        <ChoiceField label="Tax treatment" empty="Not set" options={TAX_LABEL} value={draft.taxTreatment} onChange={(taxTreatment) => edit({ taxTreatment })} />
      </div>
      <div>
        <Check label="Invoice issued" checked={draft.invoiceIssued} onChange={(invoiceIssued) => edit({ invoiceIssued })} />
        <Check label="Proof of payment saved" hint="A bank statement or proof of payment you can find again" checked={draft.proofOnFile} onChange={(proofOnFile) => edit({ proofOnFile })} />
      </div>
      <NotesField label="Notes" rows={4} value={draft.notes} onChange={(notes) => edit({ notes })} />
    </EditPanel>
  );
}

function Check({ label, hint, checked = false, onChange }: { label: string; hint?: string; checked?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 md:min-h-9">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-accent" />
      <span className="text-ui text-ink-primary">
        {label}
        {hint && <span className="block text-xs text-ink-tertiary">{hint}</span>}
      </span>
    </label>
  );
}
