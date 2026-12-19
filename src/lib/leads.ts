// Leads and outreach: types, wording, what to do next, and the daily count.

import { localDate } from '@/lib/dates';

export type LeadStage =
  | 'new' | 'emailed' | 'followed_up' | 'replied' | 'quote' | 'meeting' | 'won' | 'no_response' | 'not_interested';
export type LeadPriority = 'high' | 'medium' | 'low';
export type WebsiteStatus = 'none' | 'outdated' | 'basic' | 'inactive' | 'unclear';
export type EmailConfidence = 'confirmed' | 'directory' | 'uncertain';

export type Lead = {
  id: string;
  workspaceId: string;
  userId: string; // author
  name: string;
  stage: LeadStage;
  priority?: LeadPriority;
  contactPerson?: string;
  email?: string;
  emailConfidence?: EmailConfidence;
  phone?: string;
  website?: string;
  websiteStatus?: WebsiteStatus;
  socials?: string;
  industry?: string;
  location?: string;
  source?: string;
  pitch?: string;
  offer?: string;
  services?: string;
  nextFollowUp?: string; // 'YYYY-MM-DD'
  latestResponse?: string;
  optedOutOn?: string;
  clientId?: string;
  notes?: string;
};

/** One email that was sent. */
export type Outreach = {
  id: string;
  workspaceId: string;
  userId: string;
  leadId?: string;
  business: string;
  kind: 'first' | 'follow_up';
  subject?: string;
  sentOn: string;
};

export const STAGE_LABEL: Record<LeadStage, string> = {
  new: 'Not contacted',
  emailed: 'Emailed',
  followed_up: 'Followed up',
  replied: 'Replied',
  quote: 'Quote requested',
  meeting: 'Meeting booked',
  won: 'Won',
  no_response: 'No response',
  not_interested: 'Not interested',
};

export const PRIORITY_LABEL: Record<LeadPriority, string> = { high: 'High', medium: 'Medium', low: 'Low' };

export const WEBSITE_LABEL: Record<WebsiteStatus, string> = {
  none: 'No website',
  outdated: 'Outdated website',
  basic: 'Basic website',
  inactive: 'Website may be down',
  unclear: 'Website unclear',
};

export const CONFIDENCE_LABEL: Record<EmailConfidence, string> = {
  confirmed: 'Confirmed',
  directory: 'From a directory',
  uncertain: 'Not sure',
};

// ── What to do next ──────────────────────────────────────────

export type LeadGroup = 'follow-up' | 'to-email' | 'talking' | 'waiting' | 'closed';

const GROUP_LABEL: Record<LeadGroup, string> = {
  'follow-up': 'Follow up now',
  talking: 'In conversation',
  'to-email': 'To email',
  waiting: 'Waiting for a reply',
  closed: 'Closed',
};

export function groupOf(lead: Lead, today = localDate()): LeadGroup {
  if (lead.optedOutOn || ['won', 'no_response', 'not_interested'].includes(lead.stage)) return 'closed';
  if (lead.nextFollowUp && lead.nextFollowUp <= today) return 'follow-up';
  if (['replied', 'quote', 'meeting'].includes(lead.stage)) return 'talking';
  return lead.stage === 'new' ? 'to-email' : 'waiting';
}

const RANK: Record<LeadPriority, number> = { high: 0, medium: 1, low: 2 };

/** Longest overdue first, then the best prospects. */
export const compareLeads = (a: Lead, b: Lead) =>
  (a.nextFollowUp ?? '9999').localeCompare(b.nextFollowUp ?? '9999') ||
  (a.priority ? RANK[a.priority] : 3) - (b.priority ? RANK[b.priority] : 3) ||
  a.name.localeCompare(b.name);

export function groupLeads(leads: Lead[], today = localDate()) {
  return (Object.keys(GROUP_LABEL) as LeadGroup[])
    .map((key) => ({ key, label: GROUP_LABEL[key], leads: leads.filter((l) => groupOf(l, today) === key).sort(compareLeads) }))
    .filter((group) => group.leads.length > 0);
}

/** The best lead to write to next, due follow-ups first, skipping the one on screen. */
export const nextToEmail = (leads: Lead[], skipId?: string) =>
  leads.filter((l) => l.id !== skipId && l.email && ['follow-up', 'to-email'].includes(groupOf(l))).sort(compareLeads)[0];

// ── After an email ──────────────────────────────────────────────────

const FOLLOW_UP_DAYS = 7;

const isWeekday = (date: string) => ![0, 6].includes(new Date(`${date}T12:00:00`).getDay());

const addDays = (date: string, days: number) => localDate(days, new Date(`${date}T12:00:00`));

/** How the lead changes once an email went out. One follow-up is planned, not an endless series. */
export function afterEmail(lead: Lead, sentOn: string): { kind: Outreach['kind']; patch: Partial<Lead> } {
  if (lead.stage !== 'new') {
    // A reply already moved the conversation on, so the stage stays.
    return { kind: 'follow_up', patch: { stage: lead.stage === 'emailed' ? 'followed_up' : lead.stage, nextFollowUp: undefined } };
  }
  let due = addDays(sentOn, FOLLOW_UP_DAYS);
  while (!isWeekday(due)) due = addDays(due, 1);
  return { kind: 'first', patch: { stage: 'emailed', nextFollowUp: due } };
}

// ── Daily target ─────────────────────────────────────────────

export type DayCount = { date: string; first: number; followUps: number; total: number };

/** Monday to Friday of the week that `today` is in. */
export function weekCounts(outreach: Outreach[], today = localDate()): DayCount[] {
  const monday = addDays(today, -((new Date(`${today}T12:00:00`).getDay() + 6) % 7));
  return [0, 1, 2, 3, 4].map((i) => countOn(outreach, addDays(monday, i)));
}

export function countOn(outreach: Outreach[], date: string): DayCount {
  const sent = outreach.filter((o) => o.sentOn === date);
  const first = sent.filter((o) => o.kind === 'first').length;
  return { date, first, followUps: sent.length - first, total: sent.length };
}

/** There is no target at the weekend. */
export const targetOn = (date: string, target: number | undefined) => (target && isWeekday(date) ? target : undefined);
