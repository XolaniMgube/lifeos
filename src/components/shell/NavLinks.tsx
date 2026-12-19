'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import type { NavItem } from './nav';

export function NavLinks({
  label,
  items,
  collapsed = false,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="space-y-0.5">
      {items.map((item) => {
        const active = pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            aria-label={collapsed ? item.label : undefined}
            title={collapsed ? item.label : undefined}
            className={`nav-link flex h-11 items-center gap-3 rounded-control text-ui font-medium transition-colors duration-150 md:h-9 ${
              collapsed ? 'justify-center' : 'px-2.5'
            } ${active ? '' : 'text-ink-secondary hover:bg-bg-inset/60 hover:text-ink-primary'}`}
          >
            <Icon name={item.icon} size={17} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavCount({ value, overdue = 0 }: { value: number; overdue?: number }) {
  return (
    <span
      title={overdue ? `${overdue} overdue` : undefined}
      className={`min-w-[1.375rem] shrink-0 rounded-full px-1.5 text-center text-2xs font-medium leading-[1.375rem] tabular-nums ${
        overdue ? 'bg-danger/10 text-danger' : 'bg-ink-primary/[0.06] text-ink-tertiary'
      }`}
    >
      {value}
      <span className="sr-only"> open{overdue ? `, ${overdue} overdue` : ''}</span>
    </span>
  );
}
