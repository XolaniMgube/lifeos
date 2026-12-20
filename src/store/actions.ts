'use client';

// Every change to tasks, areas, workspaces and members goes through here:
// it updates the store, saves to the database and reports the outcome.

import * as db from '@/lib/db';
import { animate } from '@/lib/animate';
import { createPatchQueue, type QueueStatus } from '@/lib/patchQueue';
import { withCompletion } from '@/lib/tasks';
import { localDate } from '@/lib/dates';
import type { CalendarEvent } from '@/lib/calendar';
import { isChanged, type Doc } from '@/lib/documents';
import type { Goal } from '@/lib/goals';
import { afterEmail, type Lead, type Outreach } from '@/lib/leads';
import type { Payment, RunningCost } from '@/lib/money';
import type { Client, Project } from '@/lib/projects';
import type { Routine } from '@/lib/routines';
import type { Area, Role, WorkspaceColor, WorkspaceKind } from '@/lib/workspaces';
import { EMPTY_DIRECTORY, useStore, type Task } from '@/store/useStore';
import { useUi } from '@/store/useUi';

let idleTimer: ReturnType<typeof setTimeout> | undefined;

function report(status: QueueStatus) {
  clearTimeout(idleTimer);
  useUi.getState().setSave(status);
  if (status.state === 'saved') {
    idleTimer = setTimeout(() => useUi.getState().setSave({ state: 'idle' }), 1800);
  }
}

const taskQueue = createPatchQueue<Partial<Task>>(db.tasksTable.update, report);
const projectQueue = createPatchQueue<Partial<Project>>(db.projectsTable.update, report);
const clientQueue = createPatchQueue<Partial<Client>>(db.clientsTable.update, report);
const leadQueue = createPatchQueue<Partial<Lead>>(db.leadsTable.update, report);
const queues = [taskQueue, projectQueue, clientQueue, leadQueue];

let writing = 0;

/** Runs a one-off change. Resolves to false, with the reason shown, if it fails. */
async function attempt(change: () => Promise<void>): Promise<boolean> {
  writing++;
  report({ state: 'saving' });
  try {
    await change();
    report({ state: 'saved' });
    return true;
  } catch (error) {
    report({ state: 'error', message: error instanceof Error ? error.message : 'Could not save your change.' });
    return false;
  } finally {
    writing--;
  }
}

const store = () => useStore.getState();
const directory = () => store().directory;

// ── Session ──────────────────────────────────────────────────

export async function loadAll(userId: string, email: string | null) {
  store().setDataStatus('loading');
  store().setUserId(userId);
  store().setUserEmail(email);
  try {
    await refresh();
    store().setDataStatus('ready');
  } catch (error) {
    store().setDataStatus('error', error instanceof Error ? error.message : 'Could not load your data.');
  }
}

async function refresh() {
  const userId = store().userId;
  if (!userId) return;
  const data = await db.loadAppData(userId);
  if (store().userId === userId) show(data); // not signed out or switched account meanwhile
}

function show(data: db.AppData) {
  const { drafts } = useUi.getState();
  store().setDirectory({
    workspaces: data.workspaces,
    members: data.members,
    profiles: data.profiles,
    areas: data.areas,
    clients: data.clients,
    projects: data.projects,
    payments: data.payments,
    costs: data.costs,
    leads: data.leads,
    outreach: data.outreach,
    // A document being edited stays, even if it was deleted elsewhere: its text must not vanish.
    documents: [...data.documents.filter((d) => !drafts[d.id]), ...directory().documents.filter((d) => drafts[d.id])],
    events: data.events,
    goals: data.goals,
    routines: data.routines,
    routineChecks: data.routineChecks,
  });
  store().tasks.hydrate(data.tasks);
  store().gym.hydrate(data.sessions);
}

let syncing = false;

/**
 * Fetches what changed on other devices. Never gets in the way: it waits while
 * something is being edited or saved, and drops its answer if anything changed
 * here in the meantime. Offline, what is on screen simply stays.
 * Resolves to false if it had to wait, so that it can be tried again soon.
 */
export async function sync(): Promise<boolean> {
  const busy = () => writing > 0 || hasUnsavedEdits() || Boolean(useUi.getState().draggingTaskId) || Boolean(document.querySelector('dialog[open]'));
  const { userId, dataStatus, directory: before, tasks } = store();
  if (syncing || !userId || dataStatus !== 'ready' || busy()) return false;
  syncing = true;
  try {
    const data = await db.loadAppData(userId);
    const now = store();
    if (now.userId !== userId || now.directory !== before || now.tasks.tasks !== tasks.tasks || busy()) return false;
    show(data);
    return true;
  } catch {
    return true; // no connection: the next turn is soon enough
  } finally {
    syncing = false;
  }
}

/** Leaves nothing of the previous account in memory. */
export function clearAll() {
  queues.forEach((queue) => queue.reset());
  store().setUserId(null);
  store().setUserEmail(null);
  store().setDirectory(EMPTY_DIRECTORY);
  store().tasks.hydrate([]);
  store().gym.hydrate([]);
  useUi.setState({ openTaskId: null, openEvent: null, quickAdd: null, paletteOpen: false, toast: null, drafts: {}, draggingTaskId: null, save: { state: 'idle' } });
}

export const flushEdits = async () => {
  await Promise.all(queues.map((queue) => queue.flushAll()));
};
export const hasUnsavedEdits = () => queues.some((queue) => queue.hasPending());
/** Changed documents wait for their Save button, so leaving has to ask first. */
export const hasUnsavedDrafts = () =>
  directory().documents.some((d) => {
    const draft = useUi.getState().drafts[d.id];
    return draft && isChanged(draft, d);
  });

// ── Tasks ────────────────────────────────────────────────────

export type NewTask = Pick<Task, 'title' | 'workspaceId'> &
  Partial<Pick<Task, 'priority' | 'dueDate' | 'areaId' | 'projectId' | 'assigneeId' | 'goalId' | 'estimateMinutes' | 'notes'>>;

export async function createTask(input: NewTask): Promise<boolean> {
  const userId = store().userId;
  if (!userId) {
    report({ state: 'error', message: 'Your session expired. Sign in again.' });
    return false;
  }
  const task: Task = {
    id: crypto.randomUUID(),
    userId,
    status: 'open',
    priority: 'medium',
    createdAt: new Date().toISOString(),
    ...input,
  };
  return attempt(async () => {
    await db.tasksTable.insert(task);
    store().tasks.addTask(task);
  });
}

export function editTask(id: string, patch: Partial<Task>) {
  const full = withCompletion(patch);
  store().tasks.updateTask(id, full);
  const { workspaceId } = patch;
  if (workspaceId) {
    // The database moves the time blocked for it as well.
    store().setDirectory({ events: directory().events.map((e) => (e.taskId === id ? { ...e, workspaceId } : e)) });
  }
  // Typing is debounced; single decisions such as completing a task save at once.
  const typing = 'title' in patch || 'notes' in patch;
  taskQueue.push(id, full, typing ? 500 : 0);
}

/** A one-click change from a list: rows glide into place, and it can be undone. */
export function quickEdit(task: Task, patch: Partial<Task>, message: string) {
  const full = withCompletion(patch);
  const before = Object.fromEntries(Object.keys(full).map((key) => [key, task[key as keyof Task]]));
  const apply = (change: Partial<Task>) => animate(() => editTask(task.id, change));
  apply(full);
  useUi.getState().setToast({ message, undo: () => apply(before) });
}

export function removeTask(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.tasksTable.remove(id);
    taskQueue.drop(id);
    store().tasks.deleteTask(id);
    store().setDirectory({ events: directory().events.map((e) => (e.taskId === id ? { ...e, taskId: undefined } : e)) });
  });
}

// ── Calendar ─────────────────────────────────────────────────

/** Adds the event, or saves every field of one that exists. */
export function saveEvent(event: CalendarEvent): Promise<boolean> {
  const { id, workspaceId } = event;
  return attempt(async () => {
    if (directory().events.some((e) => e.id === id)) await db.eventsTable.update(id, { ...editable(event), workspaceId });
    else await db.eventsTable.insert(event);
    store().setDirectory({ events: [...directory().events.filter((e) => e.id !== id), event] });
  });
}

export async function moveEvent(event: CalendarEvent, date: string, message: string) {
  if (!(await saveEvent({ ...event, date }))) return;
  useUi.getState().setToast({ message, undo: () => void saveEvent(event) });
}

export function removeEvent(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.eventsTable.remove(id);
    store().setDirectory({ events: directory().events.filter((e) => e.id !== id) });
  });
}

// ── Goals and routines ───────────────────────────────────────

/** Adds the goal, or replaces the one with the same id. */
export function saveGoal(input: Goal): Promise<boolean> {
  const goal: Goal = { ...input, completedAt: input.status === 'done' ? input.completedAt ?? new Date().toISOString() : undefined };
  return attempt(async () => {
    if (directory().goals.some((g) => g.id === goal.id)) {
      await db.goalsTable.update(goal.id, editable(goal));
      store().setDirectory({ goals: directory().goals.map((g) => (g.id === goal.id ? goal : g)) });
    } else {
      await db.goalsTable.insert(goal);
      store().setDirectory({ goals: [...directory().goals, goal] });
    }
  });
}

/** Counts one more towards a goal, such as a finished book. */
export async function countTowards(goal: Goal) {
  if (!(await saveGoal({ ...goal, currentValue: (goal.currentValue ?? 0) + 1 }))) return;
  useUi.getState().setToast({ message: `One more for ${goal.title}`, undo: () => void saveGoal(goal) });
}

/** Its tasks and routines stay; the database clears their link. */
export function removeGoal(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.goalsTable.remove(id);
    store().setDirectory({
      goals: directory().goals.filter((g) => g.id !== id),
      routines: directory().routines.map((r) => (r.goalId === id ? { ...r, goalId: undefined } : r)),
    });
    store().tasks.hydrate(store().tasks.tasks.map((t) => (t.goalId === id ? { ...t, goalId: undefined } : t)));
  });
}

/** Adds the routine, or replaces the one with the same id. */
export function saveRoutine(routine: Routine): Promise<boolean> {
  return attempt(async () => {
    if (directory().routines.some((r) => r.id === routine.id)) {
      await db.routinesTable.update(routine.id, editable(routine));
      store().setDirectory({ routines: directory().routines.map((r) => (r.id === routine.id ? routine : r)) });
    } else {
      await db.routinesTable.insert(routine);
      store().setDirectory({ routines: [...directory().routines, routine] });
    }
  });
}

/** The days it was done go with it. */
export function removeRoutine(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.routinesTable.remove(id);
    store().setDirectory({
      routines: directory().routines.filter((r) => r.id !== id),
      routineChecks: directory().routineChecks.filter((c) => c.routineId !== id),
    });
  });
}

let ticking: Promise<void> = Promise.resolve();

/** Ticks or unticks a day. Shown at once, and saved in the order of the taps. */
export function toggleRoutine(routineId: string, doneOn: string) {
  const check = { routineId, doneOn, userId: store().userId! };
  const others = () => directory().routineChecks.filter((c) => c.routineId !== routineId || c.doneOn !== doneOn);
  const done = others().length === directory().routineChecks.length;
  const show = (on: boolean) => store().setDirectory({ routineChecks: on ? [...others(), check] : others() });
  show(done);
  ticking = ticking
    .then(() => attempt(() => db.setRoutineCheck(check, done)))
    .then((saved) => {
      if (!saved) show(!done);
    });
}

// ── Projects and clients ─────────────────────────────────────

const isTyped = (patch: object, decisions: string[]) => Object.keys(patch).some((key) => !decisions.includes(key));

/** Returns the new project's id, or null if it could not be created. */
export async function createProject(input: Pick<Project, 'name' | 'workspaceId'> & Partial<Project>): Promise<string | null> {
  const project: Project = { id: crypto.randomUUID(), userId: store().userId!, status: 'active', ...input };
  const saved = await attempt(async () => {
    await db.projectsTable.insert(project);
    store().setDirectory({ projects: [...directory().projects, project] });
  });
  return saved ? project.id : null;
}

export function editProject(id: string, patch: Partial<Project>) {
  store().setDirectory({ projects: directory().projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  projectQueue.push(id, patch, isTyped(patch, ['status', 'paymentStatus', 'clientId']) ? 500 : 0);
}

/** Its tasks and payments stay; the database clears their link. */
export function removeProject(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.projectsTable.remove(id);
    projectQueue.drop(id);
    store().setDirectory({
      projects: directory().projects.filter((p) => p.id !== id),
      payments: directory().payments.map((p) => (p.projectId === id ? { ...p, projectId: undefined } : p)),
    });
    store().tasks.hydrate(store().tasks.tasks.map((t) => (t.projectId === id ? { ...t, projectId: undefined } : t)));
  });
}

export async function createClient(input: Pick<Client, 'name' | 'workspaceId'> & Partial<Client>): Promise<string | null> {
  const client: Client = { id: crypto.randomUUID(), userId: store().userId!, relationship: 'active', ...input };
  const saved = await attempt(async () => {
    await db.clientsTable.insert(client);
    store().setDirectory({ clients: [...directory().clients, client] });
  });
  return saved ? client.id : null;
}

export function editClient(id: string, patch: Partial<Client>) {
  store().setDirectory({ clients: directory().clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  clientQueue.push(id, patch, isTyped(patch, ['relationship', 'lastContact']) ? 500 : 0);
}

/** Its projects stay; the database clears their link. */
export function removeClient(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.clientsTable.remove(id);
    clientQueue.drop(id);
    store().setDirectory({
      clients: directory().clients.filter((c) => c.id !== id),
      projects: directory().projects.map((p) => (p.clientId === id ? { ...p, clientId: undefined } : p)),
      leads: directory().leads.map((l) => (l.clientId === id ? { ...l, clientId: undefined } : l)),
    });
  });
}

// ── Leads ────────────────────────────────────────────────────

export async function createLead(input: Pick<Lead, 'name' | 'workspaceId'> & Partial<Lead>): Promise<string | null> {
  const lead: Lead = { id: crypto.randomUUID(), userId: store().userId!, stage: 'new', ...input };
  const saved = await attempt(async () => {
    await db.leadsTable.insert(lead);
    store().setDirectory({ leads: [...directory().leads, lead] });
  });
  return saved ? lead.id : null;
}

const LEAD_DECISIONS = ['stage', 'priority', 'websiteStatus', 'emailConfidence', 'nextFollowUp', 'optedOutOn', 'clientId'];

export function editLead(id: string, patch: Partial<Lead>) {
  store().setDirectory({ leads: directory().leads.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  leadQueue.push(id, patch, isTyped(patch, LEAD_DECISIONS) ? 500 : 0);
}

/** The emails sent to it stay in the log. */
export function removeLead(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.leadsTable.remove(id);
    leadQueue.drop(id);
    store().setDirectory({
      leads: directory().leads.filter((l) => l.id !== id),
      outreach: directory().outreach.map((o) => (o.leadId === id ? { ...o, leadId: undefined } : o)),
    });
  });
}

/** For an email that was logged by mistake. */
export const removeEmail = (entry: Outreach): Promise<boolean> =>
  attempt(async () => {
    await db.outreachTable.remove(entry.id);
    store().setDirectory({ outreach: directory().outreach.filter((o) => o.id !== entry.id) });
  });

/** Counts an email that was sent, and moves the lead on. Can be undone. */
export async function logEmail(lead: Lead, subject: string, sentOn: string): Promise<boolean> {
  const { kind, patch } = afterEmail(lead, sentOn);
  const entry: Outreach = {
    id: crypto.randomUUID(),
    workspaceId: lead.workspaceId,
    userId: store().userId!,
    leadId: lead.id,
    business: lead.name,
    kind,
    subject: subject.trim() || undefined,
    sentOn,
  };
  const saved = await attempt(async () => {
    await db.outreachTable.insert(entry);
    store().setDirectory({ outreach: [...directory().outreach, entry] });
  });
  if (!saved) return false;
  editLead(lead.id, patch);
  const before: Partial<Lead> = { stage: lead.stage, nextFollowUp: lead.nextFollowUp };
  useUi.getState().setToast({
    message: `Email to ${lead.name} counted`,
    undo: () => void removeEmail(entry).then((removed) => removed && editLead(lead.id, before)),
  });
  return true;
}

/**
 * Adds many leads at once. With `sentOn`, they and the `known` leads are also
 * counted as emailed that day. If counting fails, the added leads stay, so
 * trying again only has to count them.
 */
export async function addLeads(
  workspaceId: string,
  fresh: (Pick<Lead, 'name'> & Partial<Lead>)[],
  known: Lead[],
  sentOn?: string
): Promise<boolean> {
  const userId = store().userId!;
  const added: Lead[] = fresh.map((fields) => ({ stage: 'new', ...fields, id: crypto.randomUUID(), workspaceId, userId }));
  if (added.length) {
    const saved = await attempt(async () => {
      await db.leadsTable.insertMany(added);
      store().setDirectory({ leads: [...directory().leads, ...added] });
    });
    if (!saved) return false;
  }

  const written = sentOn ? [...added, ...known] : [];
  const entries: Outreach[] = written.map((lead) => ({
    id: crypto.randomUUID(), workspaceId, userId, leadId: lead.id, business: lead.name, kind: 'first', sentOn: sentOn!,
  }));
  if (entries.length) {
    const saved = await attempt(async () => {
      await db.outreachTable.insertMany(entries);
      store().setDirectory({ outreach: [...directory().outreach, ...entries] });
    });
    if (!saved) return false;
    for (const lead of written) editLead(lead.id, afterEmail(lead, sentOn!).patch);
  }

  const addedIds = added.map((l) => l.id);
  const entryIds = entries.map((o) => o.id);
  useUi.getState().setToast({
    message: [added.length && `${added.length} added`, entries.length && `${entries.length} counted as emailed`].filter(Boolean).join(', '),
    undo: () =>
      void attempt(async () => {
        if (entryIds.length) await db.outreachTable.removeMany(entryIds);
        store().setDirectory({ outreach: directory().outreach.filter((o) => !entryIds.includes(o.id)) });
        for (const lead of known) if (sentOn) editLead(lead.id, { stage: lead.stage, nextFollowUp: lead.nextFollowUp });
        if (!addedIds.length) return;
        addedIds.forEach(leadQueue.drop);
        await db.leadsTable.removeMany(addedIds);
        store().setDirectory({ leads: directory().leads.filter((l) => !addedIds.includes(l.id)) });
      }),
  });
  return true;
}

/** Copies the contact details into a new client and links the two. Returns the client's id. */
export async function winLead(lead: Lead): Promise<string | null> {
  const { name, workspaceId, contactPerson, email, phone, industry, location, website, notes } = lead;
  const clientId = await createClient({
    name, workspaceId, contactPerson, email, phone, industry, location, website, notes, source: 'Outreach', lastContact: localDate(),
  });
  if (clientId) editLead(lead.id, { stage: 'won', clientId, nextFollowUp: undefined });
  return clientId;
}

// ── Documents ────────────────────────────────────────────────

/** Returns the document as saved, or null if it could not be. */
export async function saveDocument(doc: Doc): Promise<Doc | null> {
  let saved: Doc | null = null;
  await attempt(async () => {
    saved = await db.saveDocument({ ...doc, name: doc.name.trim() });
    store().setDirectory({ documents: [...directory().documents.filter((d) => d.id !== doc.id), saved] });
  });
  return saved;
}

export function removeDocument(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.documentsTable.remove(id);
    useUi.getState().setDraft(id, null);
    store().setDirectory({ documents: directory().documents.filter((d) => d.id !== id) });
  });
}

// ── Money ────────────────────────────────────────────────────
// Saved with a button rather than while typing: half an amount is a wrong amount.

/** Adds the payment, or replaces the one with the same id. */
export function savePayment(payment: Payment): Promise<boolean> {
  return attempt(async () => {
    const { payments } = directory();
    if (payments.some((p) => p.id === payment.id)) {
      await db.paymentsTable.update(payment.id, editable(payment));
      store().setDirectory({ payments: directory().payments.map((p) => (p.id === payment.id ? payment : p)) });
    } else {
      await db.paymentsTable.insert(payment);
      store().setDirectory({ payments: [...directory().payments, payment] });
    }
  });
}

export function removePayment(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.paymentsTable.remove(id);
    store().setDirectory({ payments: directory().payments.filter((p) => p.id !== id) });
  });
}

/** Adds the running cost, or replaces the one with the same id. */
export function saveCost(cost: RunningCost): Promise<boolean> {
  return attempt(async () => {
    const { costs } = directory();
    if (costs.some((c) => c.id === cost.id)) {
      await db.costsTable.update(cost.id, editable(cost));
      store().setDirectory({ costs: directory().costs.map((c) => (c.id === cost.id ? cost : c)) });
    } else {
      await db.costsTable.insert(cost);
      store().setDirectory({ costs: [...directory().costs, cost] });
    }
  });
}

export function removeCost(id: string): Promise<boolean> {
  return attempt(async () => {
    await db.costsTable.remove(id);
    store().setDirectory({ costs: directory().costs.filter((c) => c.id !== id) });
  });
}

/** Who wrote a record, and where it belongs, never change. */
const editable = <T extends object>(record: T) =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !['id', 'userId', 'workspaceId'].includes(key))) as Partial<T>;

// ── Workspaces ───────────────────────────────────────────────

/** Returns the new workspace id, or null if it could not be created. */
export async function createWorkspace(name: string, kind: WorkspaceKind, color: WorkspaceColor) {
  let id: string | null = null;
  await attempt(async () => {
    id = await db.createWorkspace(name, kind, color);
    await flushEdits();
    await refresh();
  });
  return id;
}

export function editWorkspace(id: string, patch: db.WorkspacePatch) {
  return attempt(async () => {
    await db.updateWorkspace(id, patch);
    store().setDirectory({
      workspaces: directory().workspaces.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    });
  });
}

// ── Areas ────────────────────────────────────────────────────

export function createArea(workspaceId: string, name: string) {
  const sortOrder =
    Math.max(0, ...directory().areas.filter((a) => a.workspaceId === workspaceId).map((a) => a.sortOrder)) + 1;
  const area: Area = { id: crypto.randomUUID(), workspaceId, name, sortOrder };
  return attempt(async () => {
    await db.insertArea(area);
    store().setDirectory({ areas: [...directory().areas, area] });
  });
}

export function editArea(id: string, patch: Partial<Area>) {
  return attempt(async () => {
    await db.updateArea(id, patch);
    store().setDirectory({ areas: directory().areas.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  });
}

/** Saves the given order, writing only the areas whose position changed. */
export function reorderAreas(ordered: Area[]) {
  const changed = ordered.map((a, i) => ({ ...a, sortOrder: i + 1 })).filter((a, i) => ordered[i].sortOrder !== i + 1);
  return attempt(async () => {
    await Promise.all(changed.map((a) => db.updateArea(a.id, { sortOrder: a.sortOrder })));
    const next = new Map(changed.map((a) => [a.id, a]));
    store().setDirectory({ areas: directory().areas.map((a) => next.get(a.id) ?? a) });
  });
}

// ── Members ──────────────────────────────────────────────────

export function addMember(workspaceId: string, email: string, role: Role) {
  return attempt(async () => {
    await db.addMember(workspaceId, email, role);
    await flushEdits();
    await refresh();
  });
}

export function changeRole(workspaceId: string, userId: string, role: Role) {
  return attempt(async () => {
    await db.updateMemberRole(workspaceId, userId, role);
    store().setDirectory({
      members: directory().members.map((m) =>
        m.workspaceId === workspaceId && m.userId === userId ? { ...m, role } : m
      ),
    });
  });
}

export function removeMember(workspaceId: string, userId: string) {
  return attempt(async () => {
    await db.removeMember(workspaceId, userId);
    await flushEdits();
    await refresh();
  });
}

// ── Profile ──────────────────────────────────────────────────

export function editDisplayName(displayName: string) {
  return attempt(async () => {
    const userId = store().userId;
    if (!userId) throw new Error('Your session expired. Sign in again.');
    await db.updateDisplayName(userId, displayName);
    store().setDirectory({
      profiles: directory().profiles.map((p) =>
        p.id === userId ? { ...p, displayName: displayName || undefined } : p
      ),
    });
  });
}
