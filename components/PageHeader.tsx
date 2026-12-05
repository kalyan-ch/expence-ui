import Link from 'next/link';

/** Page title with an optional line under it, actions on the right, and a link back to the parent page above it. */
export function PageHeader({
  title,
  subtitle,
  action,
  back,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-7">
      {back && (
        <Link href={back.href} className="-ml-2 mb-2 inline-flex items-center gap-1 rounded px-2 py-1 text-sm text-muted hover:bg-raised hover:text-fg">
          <span aria-hidden="true">←</span> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}

export const primaryButton = 'flex h-10 items-center gap-2 rounded-[10px] bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90';
export const secondaryButton = 'flex h-10 items-center gap-2 rounded-[10px] border border-line bg-surface px-4 text-sm font-medium hover:bg-raised';
