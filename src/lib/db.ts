// The only place that knows database column names.

import { createClient } from '@/lib/supabase';
import { throwIfError } from '@/lib/errors';
import type { CalendarEvent } from '@/lib/calendar';
import { localDate } from '@/lib/dates';
import type { Doc } from '@/lib/documents';
import type { Goal } from '@/lib/goals';
import type { Lead, Outreach } from '@/lib/leads';
import type { Payment, RunningCost } from '@/lib/money';
import type { Routine, RoutineCheck } from '@/lib/routines';
import type { Client, Project } from '@/lib/projects';
import type { SessionLog, Task } from '@/store/useStore';
import { hasRole, roleIn, type Area, type Member, type Profile, type Role, type Workspace, type WorkspaceColor, type WorkspaceKind } from '@/lib/workspaces';
import { features } from '@/config/features';

// ── Rows → app types ─────────────────────────────────────────
/* eslint-disable @typescript-eslint/no-explicit-any -- untyped PostgREST rows */

const toSession = (row: any): SessionLog => ({
  id: row.id,
  cycleNumber: row.cycle_number,
  dayNumber: row.day_number,
  date: row.date,
  exercises: row.exercises,
  durationMinutes: row.duration_minutes ?? undefined,
  feeling: row.feeling ?? undefined,
});

const toTask = (row: any): Task => ({
  id: row.id,
  userId: row.user_id,
  workspaceId: row.workspace_id,
  areaId: row.area_id ?? undefined,
  projectId: row.project_id ?? undefined,
  estimateMinutes: row.estimate_minutes ?? undefined,
  assigneeId: row.assignee_id ?? undefined,
  title: row.title,
  status: row.status,
  priority: row.priority,
  dueDate: row.due_date ?? undefined,
  completedAt: row.completed_at ?? undefined,
  createdAt: row.created_at,
  notes: row.notes ?? undefined,
  goalId: row.goal_id ?? undefined,
});

const toWorkspace = (row: any): Omit<Workspace, 'canSeeMoney'> => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  kind: row.kind,
  color: row.color,
  currency: row.currency,
  timezone: row.timezone,
  isDefault: row.is_default,
  hasClients: row.has_clients,
  outreachTarget: row.outreach_target ?? undefined,
  archivedAt: row.archived_at ?? undefined,
});

const toMember = (row: any): Member => ({
  workspaceId: row.workspace_id,
  userId: row.user_id,
  role: row.role,
});

const toProfile = (row: any): Profile => ({
  id: row.id,
  displayName: row.display_name ?? undefined,
  email: row.email ?? undefined,
});

const toArea = (row: any): Area => ({
  id: row.id,
  workspaceId: row.workspace_id,
  name: row.name,
  description: row.description ?? undefined,
  sortOrder: row.sort_order,
  archivedAt: row.archived_at ?? undefined,
});

// ── App types → rows ─────────────────────────────────────────

export function sessionToDb(session: SessionLog, userId: string) {
  return {
    id: session.id,
    user_id: userId,
    cycle_number: session.cycleNumber,
    day_number: session.dayNumber,
    date: session.date,
    exercises: session.exercises,
    duration_minutes: session.durationMinutes ?? null,
    feeling: session.feeling ?? null,
  };
}

const TASK_COLUMNS: Record<keyof Task, string> = {
  id: 'id',
  userId: 'user_id',
  workspaceId: 'workspace_id',
  areaId: 'area_id',
  projectId: 'project_id',
  assigneeId: 'assignee_id',
  estimateMinutes: 'estimate_minutes',
  title: 'title',
  status: 'status',
  priority: 'priority',
  dueDate: 'due_date',
  completedAt: 'completed_at',
  createdAt: 'created_at',
  notes: 'notes',
  goalId: 'goal_id',
};

const CLIENT_COLUMNS: Record<keyof Client, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  name: 'name',
  contactPerson: 'contact_person',
  email: 'email',
  phone: 'phone',
  industry: 'industry',
  location: 'location',
  website: 'website',
  source: 'source',
  relationship: 'relationship',
  lastContact: 'last_contact',
  notes: 'notes',
};

const PROJECT_COLUMNS: Record<keyof Project, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  clientId: 'client_id',
  name: 'name',
  status: 'status',
  nextAction: 'next_action',
  type: 'type',
  paymentStatus: 'payment_status',
  quoted: 'quoted',
  referralCut: 'referral_cut',
  bookedUnder: 'booked_under',
  startedOn: 'started_on',
  deliveredOn: 'delivered_on',
  liveUrl: 'live_url',
  repoUrl: 'repo_url',
  stack: 'stack',
  notes: 'notes',
};

const PAYMENT_COLUMNS: Record<keyof Payment, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  projectId: 'project_id',
  reference: 'reference',
  amount: 'amount',
  receivedOn: 'received_on',
  paidInto: 'paid_into',
  taxTreatment: 'tax_treatment',
  invoiceIssued: 'invoice_issued',
  proofOnFile: 'proof_on_file',
  notes: 'notes',
};

const COST_COLUMNS: Record<keyof RunningCost, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  name: 'name',
  category: 'category',
  billing: 'billing',
  amount: 'amount',
  notes: 'notes',
};

const LEAD_COLUMNS: Record<keyof Lead, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  name: 'name',
  stage: 'stage',
  priority: 'priority',
  contactPerson: 'contact_person',
  email: 'email',
  emailConfidence: 'email_confidence',
  phone: 'phone',
  website: 'website',
  websiteStatus: 'website_status',
  socials: 'socials',
  industry: 'industry',
  location: 'location',
  source: 'source',
  pitch: 'pitch',
  offer: 'offer',
  services: 'services',
  nextFollowUp: 'next_follow_up',
  latestResponse: 'latest_response',
  optedOutOn: 'opted_out_on',
  clientId: 'client_id',
  notes: 'notes',
};

const OUTREACH_COLUMNS: Record<keyof Outreach, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  leadId: 'lead_id',
  business: 'business',
  kind: 'kind',
  subject: 'subject',
  sentOn: 'sent_on',
};

const DOC_COLUMNS: Record<keyof Doc, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  name: 'name',
  category: 'category',
  version: 'version',
  reviewedOn: 'reviewed_on',
  body: 'body',
  updatedAt: 'updated_at',
};

const EVENT_COLUMNS: Record<keyof CalendarEvent, string> = {
  id: 'id',
  workspaceId: 'workspace_id',
  userId: 'user_id',
  kind: 'kind',
  title: 'title',
  date: 'event_date',
  startsAt: 'starts_at',
  endsAt: 'ends_at',
  taskId: 'task_id',
  place: 'place',
  notes: 'notes',
};

const GOAL_COLUMNS: Record<keyof Goal, string> = {
  id: 'id',
  userId: 'user_id',
  workspaceId: 'workspace_id',
  title: 'title',
  status: 'status',
  createdAt: 'created_at',
  completedAt: 'completed_at',
  targetDate: 'target_date',
  why: 'why',
  metricLabel: 'metric_label',
  currentValue: 'current_value',
  targetValue: 'target_value',
};

const ROUTINE_COLUMNS: Record<keyof Routine, string> = {
  id: 'id',
  userId: 'user_id',
  name: 'name',
  part: 'part',
  days: 'days',
  timesPerWeek: 'times_per_week',
  goalId: 'goal_id',
  pausedAt: 'paused_at',
};

const CHECK_COLUMNS: Record<keyof RoutineCheck, string> = { routineId: 'routine_id', userId: 'user_id', doneOn: 'done_on' };

/** Only the keys present are sent; a key set to undefined clears its column. */
function toRow<T extends object>(columns: Record<keyof T, string>, patch: Partial<T>): Record<string, unknown> {
  return Object.fromEntries((Object.keys(patch) as (keyof T)[]).map((key) => [columns[key], patch[key] ?? null]));
}

function fromRow<T extends object>(columns: Record<keyof T, string>, row: any): T {
  return Object.fromEntries(
    (Object.keys(columns) as (keyof T)[]).map((key) => [key, row[columns[key]] ?? undefined])
  ) as T;
}

/** Postgres answers times as 14:00:00. */
const toEvent = (row: any): CalendarEvent => {
  const event = fromRow<CalendarEvent>(EVENT_COLUMNS, row);
  return { ...event, startsAt: event.startsAt.slice(0, 5), endsAt: event.endsAt.slice(0, 5) };
};

export const taskPatchToDb = (patch: Partial<Task>) => toRow<Task>(TASK_COLUMNS, patch);

// ── Reads ────────────────────────────────────────────────────

const PAGE = 1000;

/** Reads past the API's 1000-row cap, which would otherwise drop rows silently. */
async function readAll(
  page: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>
): Promise<any[]> {
  const rows: any[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    throwIfError(error);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

/**
 * Empty when the table does not exist yet, so the app keeps working between
 * updating the code and applying the matching migration.
 */
async function readIfPresent(page: Parameters<typeof readAll>[0]): Promise<any[]> {
  const { error } = await page(0, 0);
  return error?.code === 'PGRST205' || error?.code === '42P01' ? [] : readAll(page);
}

export type AppData = {
  workspaces: Workspace[];
  members: Member[];
  profiles: Profile[];
  areas: Area[];
  clients: Client[];
  projects: Project[];
  payments: Payment[];
  costs: RunningCost[];
  leads: Lead[];
  outreach: Outreach[];
  documents: Doc[];
  events: CalendarEvent[];
  tasks: Task[];
  goals: Goal[];
  routines: Routine[];
  routineChecks: RoutineCheck[];
  sessions: SessionLog[];
};

/** Everything the signed-in user may see. Row Level Security decides what that is. */
export async function loadAppData(userId: string): Promise<AppData> {
  const db = createClient();
  const account = await db.rpc('ensure_my_account');
  throwIfError(account.error);

  const [workspaces, members, profiles, areas, clients, projects, payments, costs, leads, outreach, documents, events, tasks, goals, routines, routineChecks, sessions] = await Promise.all([
    readAll((a, b) => db.from('workspaces').select('*').order('id').range(a, b)),
    readAll((a, b) => db.from('workspace_members').select('*').order('workspace_id').order('user_id').range(a, b)),
    readAll((a, b) => db.from('profiles').select('*').order('id').range(a, b)),
    readAll((a, b) => db.from('areas').select('*').order('sort_order').order('id').range(a, b)),
    readAll((a, b) => db.from('clients').select('*').order('name').order('id').range(a, b)),
    readAll((a, b) => db.from('projects').select('*').order('name').order('id').range(a, b)),
    readAll((a, b) => db.from('payments').select('*').order('received_on').order('id').range(a, b)),
    readAll((a, b) => db.from('running_costs').select('*').order('name').order('id').range(a, b)),
    readAll((a, b) => db.from('leads').select('*').order('name').order('id').range(a, b)),
    readAll((a, b) => db.from('outreach').select('*').order('sent_on').order('id').range(a, b)),
    readAll((a, b) => db.from('documents').select('*').order('name').order('id').range(a, b)),
    readAll((a, b) => db.from('events').select('*').order('event_date').order('id').range(a, b)),
    readAll((a, b) => db.from('tasks').select('*').order('created_at').order('id').range(a, b)),
    readAll((a, b) => db.from('goals').select('*').order('created_at').order('id').range(a, b)),
    readIfPresent((a, b) => db.from('routines').select('*').order('name').order('id').range(a, b)),
    // Screens look back four weeks; older days stay in the database.
    readIfPresent((a, b) => db.from('routine_checks').select('*').gte('done_on', localDate(-35)).order('done_on').order('routine_id').range(a, b)),
    features.gym
      ? readAll((a, b) => db.from('gym_sessions').select('*').eq('user_id', userId).order('date').order('id').range(a, b))
      : [],
  ]);

  const memberships = members.map(toMember);
  return {
    workspaces: workspaces.map((row) => ({
      ...toWorkspace(row),
      canSeeMoney: hasRole(roleIn(memberships, row.id, userId), 'admin'),
    })),
    members: memberships,
    profiles: profiles.map(toProfile),
    areas: areas.map(toArea),
    clients: clients.map((row) => fromRow<Client>(CLIENT_COLUMNS, row)),
    projects: projects.map((row) => fromRow<Project>(PROJECT_COLUMNS, row)),
    payments: payments.map((row) => fromRow<Payment>(PAYMENT_COLUMNS, row)),
    costs: costs.map((row) => fromRow<RunningCost>(COST_COLUMNS, row)),
    leads: leads.map((row) => fromRow<Lead>(LEAD_COLUMNS, row)),
    outreach: outreach.map((row) => fromRow<Outreach>(OUTREACH_COLUMNS, row)),
    documents: documents.map((row) => fromRow<Doc>(DOC_COLUMNS, row)),
    events: events.map(toEvent),
    tasks: tasks.map(toTask),
    goals: goals.map((row) => fromRow<Goal>(GOAL_COLUMNS, row)),
    routines: routines.map((row) => fromRow<Routine>(ROUTINE_COLUMNS, row)),
    routineChecks: routineChecks.map((row) => fromRow<RoutineCheck>(CHECK_COLUMNS, row)),
    sessions: sessions.map(toSession),
  };
}

// ── Writes ───────────────────────────────────────────────────
// `.select().single()` makes a change blocked by Row Level Security fail
// loudly: Postgres reports it as "0 rows" rather than an error.

/** Insert, update and delete for one table, in the app's own field names. */
function records<T extends object>(table: string, columns: Record<keyof T, string>) {
  return {
    async insert(record: T) {
      const { error } = await createClient().from(table).insert(toRow(columns, record)).select('id').single();
      throwIfError(error);
    },
    /** All or nothing. */
    async insertMany(list: T[]) {
      const { error } = await createClient().from(table).insert(list.map((record) => toRow(columns, record)));
      throwIfError(error);
    },
    async removeMany(ids: string[]) {
      const { error } = await createClient().from(table).delete().in('id', ids);
      throwIfError(error);
    },
    async update(id: string, patch: Partial<T>) {
      const { error } = await createClient().from(table).update(toRow(columns, patch)).eq('id', id).select('id').single();
      throwIfError(error);
    },
    async remove(id: string) {
      const { error } = await createClient().from(table).delete().eq('id', id).select('id').single();
      throwIfError(error);
    },
  };
}

export const tasksTable = records<Task>('tasks', TASK_COLUMNS);
export const clientsTable = records<Client>('clients', CLIENT_COLUMNS);
export const projectsTable = records<Project>('projects', PROJECT_COLUMNS);
export const paymentsTable = records<Payment>('payments', PAYMENT_COLUMNS);
export const costsTable = records<RunningCost>('running_costs', COST_COLUMNS);
export const leadsTable = records<Lead>('leads', LEAD_COLUMNS);
export const outreachTable = records<Outreach>('outreach', OUTREACH_COLUMNS);

export const goalsTable = records<Goal>('goals', GOAL_COLUMNS);
export const routinesTable = records<Routine>('routines', ROUTINE_COLUMNS);
export const eventsTable = records<CalendarEvent>('events', EVENT_COLUMNS);
export const documentsTable = records<Doc>('documents', DOC_COLUMNS);

/**
 * Adds a new document, or saves one as a whole. Refuses if the database holds
 * a newer version than the one that was edited, so long texts are never
 * overwritten unseen. Returns what was saved.
 */
export async function saveDocument(doc: Doc): Promise<Doc> {
  const { id, workspaceId, userId, updatedAt, ...content } = doc;
  const table = createClient().from('documents');
  const request = updatedAt
    ? table.update(toRow<Doc>(DOC_COLUMNS, content)).eq('id', id).eq('updated_at', updatedAt)
    : table.insert(toRow<Doc>(DOC_COLUMNS, { id, workspaceId, userId, ...content }));
  const { data, error } = await request.select('*').maybeSingle();
  throwIfError(error);
  if (!data) throw new Error('Not saved: this document was changed or deleted somewhere else. Copy your text, then reload the page.');
  return fromRow<Doc>(DOC_COLUMNS, data);
}

/** Safe to repeat: the same day may already be ticked, or not, on another device. */
export async function setRoutineCheck(check: RoutineCheck, done: boolean) {
  const table = createClient().from('routine_checks');
  const { error } = done
    ? await table.upsert(toRow<RoutineCheck>(CHECK_COLUMNS, check), { onConflict: 'routine_id,done_on', ignoreDuplicates: true })
    : await table.delete().eq('routine_id', check.routineId).eq('done_on', check.doneOn);
  throwIfError(error);
}

export async function createWorkspace(name: string, kind: WorkspaceKind, color: WorkspaceColor): Promise<string> {
  const { data, error } = await createClient().rpc('create_workspace', { p_name: name, p_kind: kind, p_color: color });
  throwIfError(error);
  return data as string;
}

export type WorkspacePatch = Partial<Pick<Workspace, 'name' | 'color' | 'hasClients' | 'outreachTarget' | 'archivedAt'>>;

export async function updateWorkspace(id: string, patch: WorkspacePatch) {
  const row: Record<string, unknown> = {};
  if ('name' in patch) row.name = patch.name;
  if ('color' in patch) row.color = patch.color;
  if ('hasClients' in patch) row.has_clients = patch.hasClients;
  if ('outreachTarget' in patch) row.outreach_target = patch.outreachTarget ?? null;
  if ('archivedAt' in patch) row.archived_at = patch.archivedAt ?? null;
  const { error } = await createClient().from('workspaces').update(row).eq('id', id).select('id').single();
  throwIfError(error);
}

export async function insertArea(area: Area) {
  const { error } = await createClient()
    .from('areas')
    .insert({
      id: area.id,
      workspace_id: area.workspaceId,
      name: area.name,
      description: area.description ?? null,
      sort_order: area.sortOrder,
    });
  throwIfError(error);
}

export async function updateArea(id: string, patch: Partial<Area>) {
  const row: Record<string, unknown> = {};
  if ('name' in patch) row.name = patch.name;
  if ('description' in patch) row.description = patch.description ?? null;
  if ('sortOrder' in patch) row.sort_order = patch.sortOrder;
  if ('archivedAt' in patch) row.archived_at = patch.archivedAt ?? null;
  const { error } = await createClient().from('areas').update(row).eq('id', id).select('id').single();
  throwIfError(error);
}

export async function addMember(workspaceId: string, email: string, role: Role) {
  const { error } = await createClient().rpc('add_workspace_member', {
    p_workspace: workspaceId,
    p_email: email,
    p_role: role,
  });
  throwIfError(error);
}

export async function updateMemberRole(workspaceId: string, userId: string, role: Role) {
  const { error } = await createClient()
    .from('workspace_members')
    .update({ role })
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .select('user_id')
    .single();
  throwIfError(error);
}

export async function removeMember(workspaceId: string, userId: string) {
  // No `.select()` here: someone who leaves can no longer read the deleted row.
  const { error } = await createClient()
    .from('workspace_members')
    .delete()
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId);
  throwIfError(error);
}

export async function updateDisplayName(userId: string, displayName: string) {
  const { error } = await createClient()
    .from('profiles')
    .update({ display_name: displayName || null })
    .eq('id', userId)
    .select('id')
    .single();
  throwIfError(error);
}

