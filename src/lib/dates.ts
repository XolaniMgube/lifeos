// Dates are local calendar days ('YYYY-MM-DD') so nothing shifts across UTC.

export function localDate(offsetDays = 0, from: Date = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + offsetDays);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000
  );
}

/** The local calendar day of an ISO timestamp. */
export function localDayOf(iso: string): string {
  return localDate(0, new Date(iso));
}

export function formatDue(dueDate: string, today = localDate()): { label: string; overdue: boolean } {
  const diff = daysBetween(today, dueDate);
  if (diff < 0) return { label: `${-diff}d overdue`, overdue: true };
  if (diff === 0) return { label: 'Today', overdue: false };
  if (diff === 1) return { label: 'Tomorrow', overdue: false };
  const d = new Date(`${dueDate}T12:00:00`);
  return {
    label:
      diff <= 6
        ? d.toLocaleDateString('en-ZA', { weekday: 'short' })
        : d.toLocaleDateString('en-ZA', { month: 'short', day: 'numeric' }),
    overdue: false,
  };
}

/** "Monday, 21 December" from 'YYYY-MM-DD'; pass options for shorter forms. */
export function formatDay(
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }
): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-ZA', options);
}
