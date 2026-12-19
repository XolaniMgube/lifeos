import { describe, expect, it } from 'vitest';
import {
  balanceOf, checks, formatMoney, groupPayments, missingFrom, monthlyCost, paymentsCsv, sum, taxYearLabel, taxYearOf, taxYearSpan,
  type Payment, type RunningCost,
} from './money';
import type { Project } from './projects';

const project = (patch: Partial<Project>): Project => ({ id: 'p', workspaceId: 'w', userId: 'me', name: 'Site', status: 'delivered', ...patch });
const payment = (patch: Partial<Payment>): Payment => ({
  id: 'x', workspaceId: 'w', userId: 'me', projectId: 'p', amount: 1000, invoiceIssued: false, proofOnFile: false, ...patch,
});

it('writes amounts the way they are written on a quote', () => {
  expect(formatMoney(7000)).toBe('R7,000');
  expect(formatMoney(1740.5)).toBe('R1,740.50');
  expect(sum([0.1, 0.2])).toBe(0.3);
});

describe('tax years', () => {
  it('start on 1 March', () => {
    expect(taxYearOf('2026-02-28')).toBe(2026);
    expect(taxYearOf('2026-03-01')).toBe(2027);
    expect(taxYearLabel(2027)).toBe('2026/27');
  });

  it('end on 29 February in a leap year', () => {
    expect(taxYearSpan(2028)).toBe('1 March 2027 to 29 February 2028');
    expect(taxYearSpan(2027)).toContain('28 February 2027');
  });

  it('group payments with undated ones first, then the newest year', () => {
    const groups = groupPayments([
      payment({ id: 'old', receivedOn: '2025-05-01' }),
      payment({ id: 'jan', receivedOn: '2027-01-05' }),
      payment({ id: 'none' }),
      payment({ id: 'apr', receivedOn: '2026-04-01', amount: 500.5 }),
    ]);
    expect(groups.map((g) => [g.year, g.payments.map((p) => p.id), g.total])).toEqual([
      [undefined, ['none'], 1000],
      [2027, ['jan', 'apr'], 1500.5],
      [2026, ['old'], 1000],
    ]);
  });
});

describe('what is owed', () => {
  it('is the quote less the referral cut and what has come in', () => {
    const p = project({ paymentStatus: 'partial', quoted: 7000, referralCut: 1000 });
    expect(balanceOf(p, [payment({ amount: 2500 }), payment({ projectId: 'other' })])).toEqual({ received: 2500, expected: 6000, owed: 3500 });
  });

  it('is unknown without a quote, and nothing once paid or never below zero', () => {
    expect(balanceOf(project({ paymentStatus: 'outstanding' }), []).owed).toBeUndefined();
    expect(balanceOf(project({ paymentStatus: 'paid', quoted: 500 }), []).owed).toBe(0);
    expect(balanceOf(project({ paymentStatus: 'partial', quoted: 500 }), [payment({})]).owed).toBe(0);
  });
});

it('finds records that contradict each other or are incomplete', () => {
  const complete = payment({ projectId: 'a', receivedOn: '2026-05-01', paidInto: 'business', taxTreatment: 'undeclared', proofOnFile: true });
  expect(missingFrom(complete)).toEqual([]);
  expect(missingFrom(payment({ taxTreatment: 'review' }))).toEqual(['date', 'account', 'tax treatment', 'proof of payment']);
  const found = checks(
    [
      project({ id: 'a', name: 'A', paymentStatus: 'partial', quoted: 1000 }),
      project({ id: 'b', name: 'B', paymentStatus: 'paid' }),
      project({ id: 'c', name: 'C', paymentStatus: 'outstanding' }),
      project({ id: 'd', name: 'D', paymentStatus: 'portfolio' }),
    ],
    [complete]
  );
  expect(found.map((c) => [c.kind, 'project' in c && c.project.id])).toEqual([['settled', 'a'], ['unrecorded', 'b']]);
});

it('spreads a yearly cost over the months', () => {
  const cost = (billing: RunningCost['billing']): RunningCost => ({ id: 'c', workspaceId: 'w', userId: 'me', name: 'Domain', billing, amount: 120 });
  expect([cost('monthly'), cost('annual'), cost('usage'), cost('free')].map(monthlyCost)).toEqual([120, 10, 120, 0]);
});

it('writes a spreadsheet that cannot run formulas', () => {
  const csv = paymentsCsv(
    [payment({ receivedOn: '2026-05-01', reference: '=HYPERLINK("x")', notes: 'Paid, "late"' })],
    () => 'Site',
    () => 'Thabo'
  );
  expect(csv.split('\r\n')[1]).toBe(
    `2026-05-01,2026/27,"'=HYPERLINK(""x"")",Thabo,Site,1000.00,,,No,No,"Paid, ""late"""`
  );
});
