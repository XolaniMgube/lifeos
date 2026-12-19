import { describe, expect, it } from 'vitest';
import { afterEmail, countOn, groupLeads, groupOf, nextToEmail, targetOn, weekCounts, type Lead, type Outreach } from './leads';

const lead = (patch: Partial<Lead>): Lead => ({ id: patch.name ?? 'x', workspaceId: 'w', userId: 'me', name: 'X', stage: 'new', ...patch });
const sent = (sentOn: string, kind: Outreach['kind'] = 'first'): Outreach => ({ id: `${sentOn}${Math.random()}`, workspaceId: 'w', userId: 'me', business: 'X', kind, sentOn });

it('sorts leads by what they need, longest overdue and highest priority first', () => {
  const groups = groupLeads(
    [
      lead({ name: 'Low', priority: 'low' }),
      lead({ name: 'High', priority: 'high' }),
      lead({ name: 'Unscored' }),
      lead({ name: 'Late', stage: 'emailed', nextFollowUp: '2026-10-05' }),
      lead({ name: 'Later', stage: 'emailed', nextFollowUp: '2026-09-29' }),
      lead({ name: 'Waiting', stage: 'emailed', nextFollowUp: '2026-12-30' }),
      lead({ name: 'Chatting', stage: 'quote' }),
      lead({ name: 'Lost', stage: 'not_interested', nextFollowUp: '2026-10-05' }),
    ],
    '2026-12-21'
  );
  expect(groups.map((g) => [g.key, g.leads.map((l) => l.name)])).toEqual([
    ['follow-up', ['Later', 'Late']],
    ['talking', ['Chatting']],
    ['to-email', ['High', 'Low', 'Unscored']],
    ['waiting', ['Waiting']],
    ['closed', ['Lost']],
  ]);
});

it('never offers someone who opted out or has no address', () => {
  const gone = lead({ name: 'Gone', email: 'a@b.c', priority: 'high', optedOutOn: '2026-12-01' });
  expect(groupOf(gone)).toBe('closed');
  const good = lead({ name: 'Good', email: 'g@b.c' });
  expect(nextToEmail([gone, lead({ name: 'No address', priority: 'high' }), good])?.name).toBe('Good');
  expect(nextToEmail([good], 'Good')).toBeUndefined();
  const late = lead({ name: 'Late', email: 'l@b.c', stage: 'emailed', nextFollowUp: '2026-01-05' });
  expect(nextToEmail([good, late])?.name).toBe('Late');
});

describe('after an email', () => {
  it('plans one follow-up a week later, on a weekday', () => {
    expect(afterEmail(lead({}), '2026-12-21')).toEqual({ kind: 'first', patch: { stage: 'emailed', nextFollowUp: '2026-12-28' } });
    expect(afterEmail(lead({}), '2026-12-19').patch.nextFollowUp).toBe('2026-12-28'); // a Saturday moves to Monday
  });

  it('plans nothing after the follow-up, and keeps a conversation where it is', () => {
    expect(afterEmail(lead({ stage: 'emailed' }), '2026-12-21')).toEqual({ kind: 'follow_up', patch: { stage: 'followed_up', nextFollowUp: undefined } });
    expect(afterEmail(lead({ stage: 'meeting' }), '2026-12-21').patch.stage).toBe('meeting');
  });
});

describe('the daily target', () => {
  it('counts first emails and follow-ups', () => {
    expect(countOn([sent('2026-12-21'), sent('2026-12-21', 'follow_up'), sent('2026-12-18')], '2026-12-21')).toMatchObject({ first: 1, followUps: 1, total: 2 });
  });

  it('applies on weekdays only', () => {
    expect(targetOn('2026-12-21', 10)).toBe(10);
    expect(targetOn('2026-12-19', 10)).toBeUndefined();
    expect(targetOn('2026-12-21', undefined)).toBeUndefined();
  });

  it('shows Monday to Friday, also on a Sunday', () => {
    expect(weekCounts([sent('2026-12-18')], '2026-12-20').map((d) => [d.date, d.total])).toEqual([
      ['2026-12-14', 0], ['2026-12-15', 0], ['2026-12-16', 0], ['2026-12-17', 0], ['2026-12-18', 1],
    ]);
  });
});
