'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CostPanel } from '@/components/money/CostPanel';
import { PaymentPanel, type PaymentDraft } from '@/components/money/PaymentPanel';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { Stat } from '@/components/ui/Stat';
import { useCurrentWorkspace, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { formatDay, localDate } from '@/lib/dates';
import {
  balanceOf, BILLING_LABEL, checks, formatMoney, groupPayments, monthlyCost, PAID_INTO_LABEL, paymentsCsv, sum, taxYearLabel,
  taxYearOf, taxYearSpan, type Check, type Payment, type PaymentGroup, type RunningCost,
} from '@/lib/money';
import { owesMoney, PAYMENT_LABEL } from '@/lib/projects';
import type { Workspace } from '@/lib/workspaces';
import { editProject } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function MoneyRoute() {
  const workspace = useCurrentWorkspace()!;
  if (!workspace.canSeeMoney || !workspace.hasClients) {
    return (
      <Page>
        <PageHeader title="Money" />
        <div className="card"><Empty title="There is no money page for you in this workspace." /></div>
      </Page>
    );
  }
  return <MoneyPage key={workspace.id} workspace={workspace} />;
}

function MoneyPage({ workspace }: { workspace: Workspace }) {
  const href = useWorkspaceHref();
  const projects = useStore((s) => s.directory.projects).filter((p) => p.workspaceId === workspace.id);
  const clients = useStore((s) => s.directory.clients);
  const payments = useStore((s) => s.directory.payments).filter((p) => p.workspaceId === workspace.id);
  const costs = useStore((s) => s.directory.costs)
    .filter((c) => c.workspaceId === workspace.id)
    .sort((a, b) => monthlyCost(b) - monthlyCost(a) || a.name.localeCompare(b.name));
  const [payment, setPayment] = useState<PaymentDraft | null>(null);
  const [cost, setCost] = useState<Partial<RunningCost> | null>(null);

  const money = (amount: number) => formatMoney(amount, workspace.currency);
  const projectOf = (id?: string) => projects.find((p) => p.id === id);
  const nameOf = (id?: string) => projectOf(id)?.name ?? '';
  const year = taxYearOf(localDate());
  const groups = groupPayments(payments);
  const owing = projects
    .filter(owesMoney)
    .map((project) => ({ project, owed: balanceOf(project, payments).owed }))
    .filter((row) => row.owed !== 0)
    .sort((a, b) => (b.owed ?? -1) - (a.owed ?? -1) || a.project.name.localeCompare(b.project.name));
  const unknown = owing.filter((row) => row.owed === undefined).length;
  const owed = sum(owing.map((row) => row.owed ?? 0));
  const toCheck = checks(projects, payments);

  function download(group: PaymentGroup) {
    const csv = paymentsCsv(group.payments, nameOf, (id) => clients.find((c) => c.id === projectOf(id)?.clientId)?.name ?? '');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `${workspace.slug}-payments-${group.year ? taxYearLabel(group.year).replace('/', '-') : 'no-date'}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <Page wide>
      <PageHeader
        title="Money"
        subtitle={`What ${workspace.name} was paid, is still owed and costs to run`}
        actions={<button onClick={() => setPayment({})} className="btn btn-primary"><Icon name="plus" size={16} />Record a payment</button>}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
        <Stat label={`Received in ${taxYearLabel(year)}`} value={money(groups.find((g) => g.year === year)?.total ?? 0)} href="#payments" />
        <Stat label={owed > 0 && unknown ? 'Still owed, at least' : 'Still owed to you'} value={owed === 0 && unknown ? 'Unknown' : money(owed)} href="#owed" />
        <div className="col-span-2 lg:col-span-1">
          <Stat label="Running costs a month" value={money(sum(costs.map(monthlyCost)))} href="#costs" />
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          {toCheck.length > 0 && (
            <section className="card overflow-hidden">
              <h2 className="section-title px-4 pt-3.5">To check <span className="count ml-1">{toCheck.length}</span></h2>
              <p className="px-4 pb-2.5 text-xs text-ink-tertiary">Gaps in the record that SARS or a client could ask about.</p>
              <ul aria-label="To check" className="divide-y divide-line/60 border-t border-line/60">
                {toCheck.map((check) => (
                  <CheckRow
                    key={`${check.kind}-${'project' in check ? check.project.id : check.payment.id}`}
                    check={check}
                    title={'project' in check ? check.project.name : check.payment.reference || nameOf(check.payment.projectId) || money(check.payment.amount)}
                    onOpen={setPayment}
                  />
                ))}
              </ul>
            </section>
          )}

          <section id="payments" className="scroll-mt-24 space-y-5">
            {groups.length === 0 ? (
              <div className="card"><Empty title="No payments recorded yet." /></div>
            ) : (
              groups.map((group) => (
                <section key={group.year ?? 'none'} className="card overflow-hidden">
                  <div className="flex items-start gap-3 px-4 pb-2.5 pt-3.5">
                    <div className="min-w-0 flex-1">
                      <h2 className="section-title">{group.year ? `Received in ${taxYearLabel(group.year)}` : 'Received, date not known'}</h2>
                      <p className="text-xs text-ink-tertiary">{group.year ? taxYearSpan(group.year) : 'Add the date to place it in a tax year'}</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{money(group.total)}</span>
                    <button
                      onClick={() => download(group)}
                      aria-label={`Download payments ${group.year ? `for ${taxYearLabel(group.year)}` : 'without a date'} as a spreadsheet`}
                      title="Download as a spreadsheet"
                      className="btn btn-ghost btn-icon -my-2 -mr-2 shrink-0"
                    >
                      <Icon name="download" size={16} />
                    </button>
                  </div>
                  <ul aria-label={group.year ? `Payments in ${taxYearLabel(group.year)}` : 'Payments without a date'} className="divide-y divide-line/60 border-t border-line/60">
                    {group.payments.map((p) => (
                      <PaymentRow key={p.id} payment={p} project={nameOf(p.projectId)} amount={money(p.amount)} onOpen={() => setPayment(p)} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section id="owed" className="card scroll-mt-24 overflow-hidden">
            <h2 className="section-title px-4 pb-2.5 pt-3.5">Still owed to you</h2>
            <div className="border-t border-line/60">
              {owing.length === 0 ? (
                <p className="px-4 py-3 text-ui text-ink-tertiary">No project is waiting for money.</p>
              ) : (
                <ul aria-label="Still owed" className="divide-y divide-line/60">
                  {owing.map(({ project, owed }) => (
                    <li key={project.id}>
                      <Link href={href(workspace, `/projects/${project.id}`)} className="flex min-h-11 items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-bg-raised">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-ui font-medium">{project.name}</span>
                          <span className="block truncate text-xs text-ink-tertiary">{PAYMENT_LABEL[project.paymentStatus!]}</span>
                        </span>
                        <span className={`shrink-0 tabular-nums ${owed === undefined ? 'text-xs text-ink-tertiary' : 'text-ui'}`}>
                          {owed === undefined ? 'No quote saved' : money(owed)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section id="costs" className="card scroll-mt-24 overflow-hidden">
            <div className="flex items-center justify-between px-4 pb-2.5 pt-3.5">
              <h2 className="section-title">Running costs</h2>
              <button onClick={() => setCost({})} className="btn btn-ghost -my-2 -mr-2 !px-2.5 text-xs"><Icon name="plus" size={14} />Add</button>
            </div>
            <div className="border-t border-line/60">
              {costs.length === 0 ? (
                <p className="px-4 py-3 text-ui text-ink-tertiary">No subscriptions or services yet.</p>
              ) : (
                <ul aria-label="Running costs" className="divide-y divide-line/60">
                  {costs.map((c) => (
                    <li key={c.id}>
                      <button onClick={() => setCost(c)} className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-150 hover:bg-bg-raised">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-ui font-medium">{c.name}</span>
                          {c.category && <span className="block truncate text-xs text-ink-tertiary">{c.category}</span>}
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={`block text-ui tabular-nums ${c.billing === 'free' ? 'text-ink-tertiary' : ''}`}>{c.billing === 'free' ? 'Free' : money(c.amount)}</span>
                          {(c.billing === 'annual' || c.billing === 'usage') && <span className="block text-xs text-ink-tertiary">{BILLING_LABEL[c.billing]}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </aside>
      </div>

      {payment && <PaymentPanel payment={payment} workspace={workspace} onClose={() => setPayment(null)} />}
      {cost && <CostPanel cost={cost} workspace={workspace} onClose={() => setCost(null)} />}
    </Page>
  );
}

function CheckRow({ check, title, onOpen }: { check: Check; title: string; onOpen: (payment: PaymentDraft) => void }) {
  const [text, action, run] =
    check.kind === 'incomplete'
      ? [`Payment is missing: ${check.missing.join(', ')}`, 'Complete', () => onOpen(check.payment)]
      : check.kind === 'settled'
        ? [`${PAYMENT_LABEL[check.project.paymentStatus!]}, but the payments cover the full quote`, 'Mark as paid', () => editProject(check.project.id, { paymentStatus: 'paid' })]
        : ['Paid in full, but no payment is recorded', 'Record it', () =>
            onOpen({
              projectId: check.project.id,
              amount: balanceOf(check.project, []).expected || undefined,
              reference: check.project.name,
            })];
  return (
    <li className="flex min-h-[60px] items-center gap-3 px-4 py-2">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block text-xs text-ink-tertiary">{text}</span>
      </span>
      <button onClick={run} aria-label={`${action}: ${title}`} className="btn btn-quiet shrink-0">{action}</button>
    </li>
  );
}

function PaymentRow({ payment, project, amount, onOpen }: { payment: Payment; project: string; amount: string; onOpen: () => void }) {
  const title = payment.reference || project || 'Payment';
  const about = [
    payment.receivedOn && formatDay(payment.receivedOn, { day: 'numeric', month: 'short', year: 'numeric' }),
    title !== project && project,
    payment.paidInto && PAID_INTO_LABEL[payment.paidInto],
  ].filter(Boolean).join(' · ');
  return (
    <li>
      <button onClick={onOpen} className="flex min-h-[60px] w-full items-center gap-4 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-bg-raised">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          {about && <span className="block truncate text-xs text-ink-tertiary">{about}</span>}
        </span>
        <span className="shrink-0 text-sm tabular-nums">{amount}</span>
      </button>
    </li>
  );
}
