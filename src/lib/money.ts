// Payments and running costs: types, wording and the arithmetic.

import { formatDay } from '@/lib/dates';
import { owesMoney, type Project } from '@/lib/projects';

export type PaidInto = 'business' | 'personal' | 'cash';
export type TaxTreatment = 'company' | 'personal' | 'undeclared' | 'loan' | 'review';

export type Payment = {
  id: string;
  workspaceId: string;
  userId: string; // author
  projectId?: string;
  reference?: string;
  /** What actually landed, after any referral cut. */
  amount: number;
  receivedOn?: string; // 'YYYY-MM-DD'
  paidInto?: PaidInto;
  taxTreatment?: TaxTreatment;
  invoiceIssued: boolean;
  proofOnFile: boolean;
  notes?: string;
};

export type Billing = 'monthly' | 'annual' | 'usage' | 'free';

export type RunningCost = {
  id: string;
  workspaceId: string;
  userId: string; // author
  name: string;
  category?: string;
  billing: Billing;
  /** Per year when billed yearly, otherwise per month. */
  amount: number;
  notes?: string;
};

export const PAID_INTO_LABEL: Record<PaidInto, string> = {
  business: 'Business account',
  personal: 'Personal account',
  cash: 'Cash',
};

export const TAX_LABEL: Record<TaxTreatment, string> = {
  undeclared: 'Not declared yet',
  company: 'Declared by the company (CIT)',
  personal: 'Declared personally (ITR12)',
  loan: 'Director loan repayment',
  review: 'Ask the tax practitioner',
};

export const BILLING_LABEL: Record<Billing, string> = {
  monthly: 'Monthly',
  annual: 'Yearly',
  usage: 'Pay as you go',
  free: 'Free',
};

/** "R7,000", with cents only when there are some. */
export function formatMoney(amount: number, currency = 'ZAR'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    trailingZeroDisplay: 'stripIfInteger',
  } as Intl.NumberFormatOptions)
    .format(amount)
    .replace(/\s/g, '');
}

/** Adds in cents, so repeated decimals cannot drift. */
export const sum = (amounts: number[]) => amounts.reduce((total, n) => total + Math.round(n * 100), 0) / 100;

export const monthlyCost = (cost: RunningCost) =>
  cost.billing === 'free' ? 0 : cost.billing === 'annual' ? cost.amount / 12 : cost.amount;

// ── Tax years ────────────────────────────────────────────────
// South Africa's runs from 1 March to the end of February. A year is known by
// the calendar year it ends in, as SARS does: 2027 is March 2026 to February 2027.

export function taxYearOf(date: string): number {
  const [year, month] = date.split('-').map(Number);
  return month >= 3 ? year + 1 : year;
}

export const taxYearLabel = (year: number) => `${year - 1}/${String(year).slice(2)}`;

export type PaymentGroup = { year?: number; payments: Payment[]; total: number };

/** Undated payments first, because they need a date, then the newest tax year. */
export function groupPayments(payments: Payment[]): PaymentGroup[] {
  const groups = new Map<number | undefined, Payment[]>();
  for (const p of payments) {
    const year = p.receivedOn ? taxYearOf(p.receivedOn) : undefined;
    groups.set(year, [...(groups.get(year) ?? []), p]);
  }
  return [...groups]
    .sort(([a], [b]) => (b ?? Infinity) - (a ?? Infinity))
    .map(([year, list]) => ({
      year,
      payments: list.sort((a, b) => (b.receivedOn ?? '').localeCompare(a.receivedOn ?? '')),
      total: sum(list.map((p) => p.amount)),
    }));
}

// ── What is owed, and what does not add up ───────────────────

export type Balance = {
  received: number;
  /** The quote less the referral cut. Unknown without a quote. */
  expected?: number;
  /** Nothing for a project that is not waiting for money; unknown without a quote. */
  owed?: number;
};

export function balanceOf(project: Project, payments: Payment[]): Balance {
  const received = sum(payments.filter((p) => p.projectId === project.id).map((p) => p.amount));
  const expected = project.quoted === undefined ? undefined : sum([project.quoted, -(project.referralCut ?? 0)]);
  if (!owesMoney(project)) return { received, expected, owed: 0 };
  return { received, expected, owed: expected === undefined ? undefined : Math.max(0, sum([expected, -received])) };
}

/** What is still needed before a payment can go to SARS. */
export function missingFrom(payment: Payment): string[] {
  return [
    !payment.receivedOn && 'date',
    !payment.paidInto && 'account',
    (!payment.taxTreatment || payment.taxTreatment === 'review') && 'tax treatment',
    !payment.proofOnFile && 'proof of payment',
  ].filter((x): x is string => Boolean(x));
}

export type Check =
  | { kind: 'incomplete'; payment: Payment; missing: string[] }
  | { kind: 'unrecorded'; project: Project }
  | { kind: 'settled'; project: Project };

/** Records that contradict each other or are missing something. */
export function checks(projects: Project[], payments: Payment[]): Check[] {
  const byName = [...projects].sort((a, b) => a.name.localeCompare(b.name));
  return [
    ...byName
      .filter((p) => owesMoney(p) && balanceOf(p, payments).owed === 0)
      .map((project) => ({ kind: 'settled' as const, project })),
    ...payments
      .map((payment) => ({ kind: 'incomplete' as const, payment, missing: missingFrom(payment) }))
      .filter((c) => c.missing.length > 0),
    ...byName
      .filter((p) => p.paymentStatus === 'paid' && balanceOf(p, payments).received === 0)
      .map((project) => ({ kind: 'unrecorded' as const, project })),
  ];
}

// ── Spreadsheet ──────────────────────────────────────────────

function cell(value: string | number): string {
  if (typeof value === 'number') return value.toFixed(2);
  // A leading =, +, - or @ would be run as a formula by Excel.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function paymentsCsv(payments: Payment[], projectName: (id?: string) => string, clientName: (id?: string) => string): string {
  const header = [
    'Date received', 'Tax year', 'Reference', 'Client', 'Project', 'Amount received', 'Paid into', 'Tax treatment',
    'Invoice issued', 'Proof of payment', 'Notes',
  ];
  const rows = [...payments]
    .sort((a, b) => (a.receivedOn ?? '').localeCompare(b.receivedOn ?? ''))
    .map((p) => [
      p.receivedOn ?? '',
      p.receivedOn ? taxYearLabel(taxYearOf(p.receivedOn)) : '',
      p.reference ?? '',
      clientName(p.projectId),
      projectName(p.projectId),
      p.amount,
      p.paidInto ? PAID_INTO_LABEL[p.paidInto] : '',
      p.taxTreatment ? TAX_LABEL[p.taxTreatment] : '',
      p.invoiceIssued ? 'Yes' : 'No',
      p.proofOnFile ? 'Yes' : 'No',
      p.notes ?? '',
    ]);
  // Excel needs the byte order mark to read accents correctly.
  return `\uFEFF${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** "1 March 2026 to 28 February 2027" */
export function taxYearSpan(year: number): string {
  const day = { day: 'numeric', month: 'long', year: 'numeric' } as const;
  const last = new Date(year, 2, 0).getDate();
  return `${formatDay(`${year - 1}-03-01`, day)} to ${formatDay(`${year}-02-${last}`, day)}`;
}
