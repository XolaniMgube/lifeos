// Meetings and blocked time. Days and times are local, as typed.

import { localDate } from '@/lib/dates';
import type { Task } from '@/store/useStore';

export type EventKind = 'meeting' | 'focus';

export type CalendarEvent = {
  id: string;
  workspaceId: string;
  userId: string; // author
  kind: EventKind;
  title: string;
  date: string; // 'YYYY-MM-DD'
  startsAt: string; // 'HH:MM'
  endsAt: string; // 'HH:MM', later the same day
  /** The task this time is for. */
  taskId?: string;
  /** An address, a room or a link. */
  place?: string;
  notes?: string;
};

export const KIND_LABEL: Record<EventKind, string> = { meeting: 'Meeting', focus: 'Focus time' };

// ── Times ────────────────────────────────────────────────────

const LAST_MINUTE = 23 * 60 + 59;

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function toTime(minutes: number): string {
  const m = Math.max(0, Math.min(minutes, LAST_MINUTE));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export const lengthOf = (e: Pick<CalendarEvent, 'startsAt' | 'endsAt'>) => toMinutes(e.endsAt) - toMinutes(e.startsAt);

export const timeRange = (e: Pick<CalendarEvent, 'startsAt' | 'endsAt'>) => `${e.startsAt}–${e.endsAt}`;

export const eventsOn = (events: CalendarEvent[], date: string) =>
  events.filter((e) => e.date === date).sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt));

/** Others at the same time. One that starts as another ends does not count. */
export const overlapping = (event: Pick<CalendarEvent, 'id' | 'date' | 'startsAt' | 'endsAt'>, events: CalendarEvent[]) =>
  eventsOn(events, event.date).filter((e) => e.id !== event.id && e.startsAt < event.endsAt && event.startsAt < e.endsAt);

/** The first gap of this length that day: from now on if it is today, otherwise from 09:00. */
export function freeSlot(events: CalendarEvent[], date: string, minutes: number, now = new Date()): { startsAt: string; endsAt: string } {
  const isToday = date === localDate(0, now);
  const from = isToday ? Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30 : 9 * 60;
  let start = from;
  for (const e of eventsOn(events, date)) {
    if (toMinutes(e.endsAt) <= start) continue;
    if (toMinutes(e.startsAt) >= start + minutes) break;
    start = toMinutes(e.endsAt);
  }
  if (start + minutes > LAST_MINUTE) start = Math.max(0, Math.min(from, LAST_MINUTE - minutes));
  return { startsAt: toTime(start), endsAt: toTime(start + minutes) };
}

// ── Months ───────────────────────────────────────────────────

/** Whole weeks, Monday to Sunday, that cover a month given as 'YYYY-MM'. */
export function monthDays(month: string): string[] {
  const first = new Date(`${month}-01T12:00:00`);
  const before = (first.getDay() + 6) % 7;
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((before + length) / 7) * 7 }, (_, i) => localDate(i - before, first));
}

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  return localDate(0, new Date(year, number - 1 + by, 1, 12)).slice(0, 7);
}

// ── How full a day is ────────────────────────────────────────

/** More than this is marked as a lot for one day. */
export const FULL_DAY = 10 * 60;

/**
 * Minutes that are booked, plus what the day's tasks still need. Time already
 * blocked for a task, on any day, is not counted twice.
 */
export function dayLoad(date: string, tasks: Task[], events: CalendarEvent[]): number {
  const booked = eventsOn(events, date).reduce((sum, e) => sum + lengthOf(e), 0);
  return tasks.reduce((sum, t) => {
    const blocked = events.filter((e) => e.taskId === t.id).reduce((m, e) => m + lengthOf(e), 0);
    return sum + Math.max(0, (t.estimateMinutes ?? 0) - blocked);
  }, booked);
}
