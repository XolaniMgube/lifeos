import Link from 'next/link';

/** A headline number that opens the work behind it. */
export function Stat({ label, value, href, alert = false }: { label: string; value: number | string; href: string; alert?: boolean }) {
  return (
    <Link
      href={href}
      className="card group block p-4 transition-colors duration-150 hover:border-ink-faint/50 hover:bg-bg-raised"
    >
      <span className="block truncate text-xs text-ink-tertiary group-hover:text-ink-secondary">{label}</span>
      <span className={`display-font mt-1 block text-[1.75rem] leading-8 ${alert && value ? 'text-danger' : ''}`}>{value}</span>
    </Link>
  );
}
