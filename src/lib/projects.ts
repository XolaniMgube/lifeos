// Clients and projects: types, wording and the rules for listing them.

import type { Task } from '@/store/useStore';

export type Relationship = 'active' | 'dormant' | 'past' | 'prospect' | 'ended';

export type Client = {
  id: string;
  workspaceId: string;
  userId: string; // author
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  industry?: string;
  location?: string;
  website?: string;
  source?: string;
  relationship?: Relationship;
  lastContact?: string; // 'YYYY-MM-DD'
  notes?: string;
};

export type ProjectStatus =
  | 'prospect' | 'scoping' | 'active' | 'waiting' | 'delivered' | 'maintenance' | 'stalled' | 'dropped';
export type PaymentStatus = 'paid' | 'partial' | 'outstanding' | 'portfolio';

export type Project = {
  id: string;
  workspaceId: string;
  userId: string; // author
  clientId?: string;
  name: string;
  status: ProjectStatus;
  nextAction?: string;
  type?: string;
  paymentStatus?: PaymentStatus;
  quoted?: number;
  referralCut?: number;
  bookedUnder?: string;
  startedOn?: string;
  deliveredOn?: string;
  liveUrl?: string;
  repoUrl?: string;
  stack?: string;
  notes?: string;
};

export const RELATIONSHIP_LABEL: Record<Relationship, string> = {
  active: 'Active',
  prospect: 'Prospect',
  dormant: 'Worth reviving',
  past: 'Past client',
  ended: 'Ended badly',
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'In progress',
  waiting: 'Waiting on client',
  scoping: 'Scoping',
  prospect: 'Quoted',
  maintenance: 'On maintenance',
  delivered: 'Delivered',
  stalled: 'Stalled',
  dropped: 'Dropped',
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  paid: 'Paid in full',
  partial: 'Partly paid',
  outstanding: 'Payment due',
  portfolio: 'Unpaid, portfolio',
};

/** Money that still has to come in. */
export const owesMoney = (project: Project) =>
  project.paymentStatus === 'outstanding' || project.paymentStatus === 'partial';

const GROUPS: { key: string; label: string; statuses: ProjectStatus[] }[] = [
  { key: 'working', label: 'Working on now', statuses: ['active', 'waiting', 'scoping'] },
  { key: 'quoted', label: 'Quoted', statuses: ['prospect'] },
  { key: 'maintenance', label: 'On maintenance', statuses: ['maintenance'] },
  { key: 'delivered', label: 'Delivered', statuses: ['delivered'] },
  { key: 'paused', label: 'Not moving', statuses: ['stalled', 'dropped'] },
];

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function groupProjects(projects: Project[]) {
  return GROUPS.map(({ key, label, statuses }) => ({
    key,
    label,
    projects: projects
      .filter((p) => statuses.includes(p.status))
      .sort((a, b) => statuses.indexOf(a.status) - statuses.indexOf(b.status) || byName(a, b)),
  })).filter((g) => g.projects.length > 0);
}

/** Whether work is still going on, so it belongs on the overview. */
export const isUnderway = (project: Project) => GROUPS[0].statuses.includes(project.status);

export function openTasksByProject(tasks: Task[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === 'open' && t.projectId) counts.set(t.projectId, (counts.get(t.projectId) ?? 0) + 1);
  }
  return counts;
}

/** Accepts "example.co.za" as people type it. Returns undefined if it cannot be a web address. */
export function toUrl(input: string): string | undefined {
  const text = input.trim();
  if (!text) return undefined;
  const url = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  return URL.canParse(url) && /^https?:\/\/[^/]+\.[^/]+/i.test(url) ? url : undefined;
}
