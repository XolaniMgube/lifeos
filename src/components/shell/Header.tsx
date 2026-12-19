'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { WorkspaceTile } from '@/components/workspace/WorkspaceMark';
import { useCurrentWorkspace, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { useUi } from '@/store/useUi';
import { AccountMenu } from './AccountMenu';
import { GLOBAL_NAV } from './nav';

/** The floating bar on every page: where you are, what you can do, who you are. */
export function Header() {
  const current = useCurrentWorkspace();
  const href = useWorkspaceHref();
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const setQuickAdd = useUi((s) => s.setQuickAdd);

  return (
    <div className="sticky top-0 z-30 print:hidden bg-bg-base/90 px-3 pb-2 pt-3 backdrop-blur md:pb-3">
      <header className="grid h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[18px] border border-line/80 bg-bg-surface pl-3 pr-2.5 shadow-card md:h-16 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:pl-4 md:pr-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="Life OS, go to My Day" className="flex shrink-0 items-center gap-2.5 rounded-control">
            <span className="display-font grid h-9 w-9 place-items-center rounded-[10px] bg-accent text-base text-bg-raised">X</span>
            <span className={`display-font text-base ${current ? 'hidden md:inline' : ''}`}>Life OS</span>
          </Link>
          {/* Phones have no centre navigation, so the workspace is named here. */}
          {current && <span className="truncate text-ui font-semibold md:hidden">{current.name}</span>}
        </div>

        <nav aria-label="Global" className="hidden items-center gap-1 md:flex">
          {GLOBAL_NAV.map((item) => (
            <HeaderLink key={item.href} href={item.href} label={item.label}>
              <Icon name={item.icon} size={18} />
            </HeaderLink>
          ))}
          {current && (
            <HeaderLink href={href(current)} label={current.name} active>
              <WorkspaceTile workspace={current} size="sm" />
            </HeaderLink>
          )}
          <HeaderLink href="/settings" label="Account settings">
            <Icon name="settings" size={18} />
          </HeaderLink>
        </nav>

        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => setPaletteOpen(true)}
            aria-label="Search"
            title="Search (Ctrl+K)"
            className="hidden h-10 w-10 place-items-center rounded-full text-ink-secondary transition-colors hover:bg-bg-inset hover:text-ink-primary md:grid"
          >
            <Icon name="search" size={18} />
          </button>
          <button
            onClick={() => setQuickAdd({ workspaceId: current?.id })}
            aria-label="New task"
            title="New task (Alt+N)"
            className="btn btn-primary hidden !h-10 !rounded-full md:inline-flex lg:pl-3 lg:pr-4"
          >
            <Icon name="plus" size={17} />
            <span className="hidden lg:inline">New task</span>
          </button>
          <AccountMenu />
        </div>
      </header>
    </div>
  );
}

/** An icon that opens into a labelled pill on the page it leads to. */
function HeaderLink({ href, label, active, children }: { href: string; label: string; active?: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const isCurrent = active ?? pathname === href;
  return (
    <Link
      href={href}
      aria-label={label}
      title={isCurrent ? undefined : label}
      aria-current={isCurrent ? 'page' : undefined}
      className={`flex h-11 items-center rounded-full text-ui font-semibold transition-colors duration-200 ${
        isCurrent ? 'bg-pill px-5 text-ink-primary' : 'w-11 justify-center text-ink-secondary hover:bg-bg-inset hover:text-ink-primary'
      }`}
    >
      {children}
      <span
        aria-hidden="true"
        className={`grid transition-[grid-template-columns,margin] duration-200 ease-out ${isCurrent ? 'ml-2.5 grid-cols-[1fr]' : 'grid-cols-[0fr]'}`}
      >
        <span className="max-w-[12rem] overflow-hidden truncate">{label}</span>
      </span>
    </Link>
  );
}
