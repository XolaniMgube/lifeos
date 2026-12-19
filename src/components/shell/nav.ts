import { features } from '@/config/features';
import type { IconName } from '@/components/ui/Icon';
import { areaNoun, type Workspace } from '@/lib/workspaces';

/** `exact` items are only current on their own page, not on pages below it. */
export type NavItem = { href: string; label: string; icon: IconName; exact?: boolean };

export const GLOBAL_NAV: NavItem[] = [
  { href: '/', label: 'My Day', icon: 'today' },
  { href: '/tasks', label: 'All my tasks', icon: 'tasks' },
];

/** Only lists screens that exist. Add an entry when its module ships. */
export function workspaceNav(workspace: Workspace, base: string): NavItem[] {
  return [
    { href: base, label: 'Overview', icon: 'overview', exact: true },
    { href: `${base}/tasks`, label: 'Tasks', icon: 'tasks' },
    { href: `${base}/projects`, label: 'Projects', icon: 'projects' },
    ...(workspace.hasClients ? [{ href: `${base}/clients`, label: 'Clients', icon: 'clients' } as const] : []),
    ...(workspace.hasClients ? [{ href: `${base}/leads`, label: 'Leads', icon: 'leads' } as const] : []),
    ...(workspace.hasClients && workspace.canSeeMoney ? [{ href: `${base}/money`, label: 'Money', icon: 'money' } as const] : []),
    ...(workspace.hasDocuments ? [{ href: `${base}/documents`, label: 'Documents', icon: 'documents' } as const] : []),
    { href: `${base}/areas`, label: areaNoun(workspace.kind).many, icon: 'areas' },
    ...(workspace.isDefault && features.goals ? [{ href: '/goals', label: 'Goals', icon: 'goals' } as const] : []),
    ...(workspace.isDefault && features.gym ? [{ href: '/gym', label: 'Training', icon: 'training' } as const] : []),
    { href: `${base}/settings`, label: 'Settings', icon: 'settings' },
  ];
}
