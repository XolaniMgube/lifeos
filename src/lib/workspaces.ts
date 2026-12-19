export const WORKSPACE_COLORS = ['green', 'blue', 'amber', 'violet', 'rose', 'slate'] as const;
export type WorkspaceColor = (typeof WORKSPACE_COLORS)[number];
export type WorkspaceKind = 'personal' | 'business';
export type Role = 'owner' | 'admin' | 'member' | 'viewer';

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  kind: WorkspaceKind;
  color: WorkspaceColor;
  currency: string;
  timezone: string;
  isDefault: boolean;
  /** Shows clients, quotes and payment status. */
  hasClients: boolean;
  /** Payments and running costs are for its owner and administrators. */
  canSeeMoney: boolean;
  /** False until the documents migration is applied. */
  hasDocuments: boolean;
  /** Emails to send each weekday. */
  outreachTarget?: number;
  archivedAt?: string;
};

export type Member = { workspaceId: string; userId: string; role: Role };
export type Profile = { id: string; displayName?: string; email?: string };
export type Area = {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  sortOrder: number;
  archivedAt?: string;
};

const RANK: Record<Role, number> = { owner: 4, admin: 3, member: 2, viewer: 1 };

/** Mirrors app_private.role_rank. The database enforces it; this only shapes the UI. */
export function hasRole(role: Role | undefined, min: Role): boolean {
  return role !== undefined && RANK[role] >= RANK[min];
}

export function roleIn(members: Member[], workspaceId: string, userId: string | null): Role | undefined {
  return members.find((m) => m.workspaceId === workspaceId && m.userId === userId)?.role;
}

/** Default personal workspace first, then personal, then business, by name. */
export function sortWorkspaces(workspaces: Workspace[]): Workspace[] {
  return [...workspaces].sort(
    (a, b) =>
      Number(b.isDefault) - Number(a.isDefault) ||
      Number(b.kind === 'personal') - Number(a.kind === 'personal') ||
      a.name.localeCompare(b.name)
  );
}

/**
 * Slugs are unique per creator, not globally, so two visible workspaces can
 * share one. Links fall back to the id in that case.
 */
export function workspaceKey(workspace: Workspace, all: Workspace[]): string {
  return all.filter((w) => w.slug === workspace.slug).length > 1 ? workspace.id : workspace.slug;
}

export function findWorkspace(key: string | undefined, all: Workspace[]): Workspace | undefined {
  if (!key) return undefined;
  return all.find((w) => w.id === key) ?? all.find((w) => workspaceKey(w, all) === key);
}

export const areaNoun = (kind: WorkspaceKind) =>
  kind === 'business'
    ? { one: 'Department', many: 'Departments' }
    : { one: 'Life area', many: 'Life areas' };

export function personName(profile: Profile | undefined): string {
  return profile?.displayName || profile?.email || 'Unknown member';
}
