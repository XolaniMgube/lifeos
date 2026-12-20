import { describe, expect, it } from 'vitest';
import type { Task } from '@/store/useStore';
import { dayLoad, freeSlot, monthDays, overlapping, shiftMonth, toTime, type CalendarEvent } from './calendar';

let n = 0;
const event = (startsAt: string, endsAt: string, patch: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: String(++n), workspaceId: 'w', userId: 'me', kind: 'meeting', title: 'X', date: '2026-12-24', startsAt, endsAt, ...patch,
});
const task = (id: string, estimateMinutes?: number): Task => ({
  id, estimateMinutes, userId: 'me', workspaceId: 'w', title: id, status: 'open', priority: 'medium', createdAt: '',
});

describe('months', () => {
  it('shows whole weeks from Monday', () => {
    const december = monthDays('2026-12');
    expect([december[0], december.at(-1), december.length]).toEqual(['2026-11-30', '2027-01-03', 35]);
    // A February that starts on a Monday fits exactly; a Sunday start needs six weeks.
    expect(monthDays('2027-02')).toHaveLength(28);
    expect(monthDays('2026-03')).toHaveLength(42);
  });

  it('steps across years', () => {
    expect([shiftMonth('2026-12', 1), shiftMonth('2027-01', -1), shiftMonth('2026-12', 14)]).toEqual(['2027-01', '2026-12', '2028-02']);
  });
});

it('finds events at the same time, not ones back to back', () => {
  const others = [event('14:00', '16:00'), event('16:00', '17:00'), event('15:00', '15:30', { date: '2026-12-25' })];
  expect(overlapping(event('15:00', '16:00'), others)).toEqual([others[0]]);
  expect(overlapping(others[0], others)).toEqual([]);
});

describe('the first free slot', () => {
  const now = new Date('2026-12-24T13:10:00');

  it('skips what is booked', () => {
    expect(freeSlot([event('09:00', '10:00'), event('10:30', '12:00')], '2026-12-24', 60, new Date('2026-12-01T08:00:00'))).toEqual({ startsAt: '12:00', endsAt: '13:00' });
    expect(freeSlot([event('09:00', '10:00'), event('11:00', '12:00')], '2026-12-24', 60, new Date('2026-12-01T08:00:00'))).toEqual({ startsAt: '10:00', endsAt: '11:00' });
  });

  it('starts from now today, and always stays within the day', () => {
    expect(freeSlot([], '2026-12-24', 90, now)).toEqual({ startsAt: '13:30', endsAt: '15:00' });
    const late = freeSlot([], '2026-12-24', 120, new Date('2026-12-24T23:40:00'));
    expect(late.endsAt > late.startsAt).toBe(true);
    const long = freeSlot([], '2026-12-25', 24 * 60, now);
    expect(long).toEqual({ startsAt: '00:00', endsAt: '23:59' });
  });
});

it('adds up a day without counting blocked work twice', () => {
  const events = [event('14:00', '16:00'), event('08:00', '10:00', { taskId: 'a', date: '2026-12-23' }), event('09:00', '10:00', { taskId: 'b' })];
  // Two booked + one blocked for b, a needs 1 more hour, b is covered, c says nothing.
  expect(dayLoad('2026-12-24', [task('a', 180), task('b', 60), task('c')], events)).toBe(120 + 60 + 60);
});

it('keeps times within a day', () => {
  expect([toTime(-5), toTime(605), toTime(5000)]).toEqual(['00:00', '10:05', '23:59']);
});
