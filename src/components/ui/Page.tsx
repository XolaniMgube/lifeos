/** Shared page frame: every screen starts at the same left edge. `wide` fills it. */
export function Page({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 sm:px-6 md:pb-16 md:pt-5 lg:px-8">
      {wide ? children : <div className="max-w-3xl">{children}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="display-font text-2xl leading-8 text-ink-primary md:text-[1.75rem] md:leading-9">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-tertiary">{subtitle}</p>}
      </div>
      {actions && <div className="flex min-w-0 max-w-full items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-5 py-8 text-center">
      <p className="text-sm text-ink-secondary">{title}</p>
      {children && <div className="mt-3 flex justify-center text-sm text-ink-tertiary">{children}</div>}
    </div>
  );
}
