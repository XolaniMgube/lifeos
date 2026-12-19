'use client';

// Every change to tasks, areas, workspaces and members goes through here:
// it updates the store, saves to the database and reports the outcome.

import * as db from '@/lib/db';
import { animate } from '@/lib/animate';
import { createPatchQueue, type QueueStatus } from '@/lib/patchQueue';
import { withCompletion } from '@/lib/tasks';
import type { Payment, RunningCost } from '@/lib/money';
import type { Client, Project } from '@/lib/projects';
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
const queues = [taskQueue, projectQueue, clientQueue];

/** Runs a one-off change. Resolves to false, with the reason shown, if it fails. */
async function attempt(change: () => Promise<void>): Promise<boolean> {
  report({ state: 'saving' });
  try {
    await change();
    report({ state: 'saved' });
    return true;
  } catch (error) {
    report({ state: 'error', message: error instanceof Error ? error.message : 'Could not save your change.' });
    return false;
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
  if (store().userId !== userId) return; // signed out or switched account meanwhile
  store().setDirectory({
    workspaces: data.workspaces,
    members: data.members,
    profiles: data.profiles,
    areas: data.areas,
    clients: data.clients,
    projects: data.projects,
    payments: data.payments,
    costs: data.costs,
  });
  store().tasks.hydrate(data.tasks);
  store().goals.hydrate(data.goals);
  store().gym.hydrate(data.sessions);
}

/** Leaves nothing of the previous account in memory. */
export function clearAll() {
  queues.forEach((queue) => queue.reset());
  store().setUserId(null);
  store().setUserEmail(null);
  store().setDirectory(EMPTY_DIRECTORY);
  store().tasks.hydrate([]);
  store().goals.hydrate([]);
  store().gym.hydrate([]);
  useUi.setState({ openTaskId: null, quickAdd: null, paletteOpen: false, toast: null, draggingTaskId: null, save: { state: 'idle' } });
}

export const flushEdits = async () => {
  await Promise.all(queues.map((queue) => queue.flushAll()));
};
export const hasUnsavedEdits = () => queues.some((queue) => queue.hasPending());

// ── Tasks ────────────────────────────────────────────────────

export type NewTask = Pick<Task, 'title' | 'workspaceId'> &
  Partial<Pick<Task, 'priority' | 'dueDate' | 'areaId' | 'projectId' | 'assigneeId' | 'notes'>>;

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
    });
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
