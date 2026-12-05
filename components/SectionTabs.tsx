'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { withMonth } from '../lib/hooks/useMonthParam';

export interface SectionTab {
  href: string;
  label: string;
  /** Shown as a small count after the label, e.g. merchants left to categorize. */
  count?: number;
  /** Sub-pages that also belong to this tab. */
  match?: string[];
}

/** The tabs inside a section (Bills, Spending, Settings). They keep the month when switching. */
export function SectionTabs({ label, tabs }: { label: string; tabs: SectionTab[] }) {
  const path = usePathname();
  const params = useSearchParams();
  return (
    <nav aria-label={label} className="mb-7 flex gap-6 overflow-x-auto border-b border-line text-[13px] font-medium">
      {tabs.map((t) => {
        const here = path === t.href || (t.match ?? []).some((m) => path.startsWith(m));
        return (
          <Link
            key={t.href}
            href={withMonth(t.href, params)}
            aria-current={here ? 'page' : undefined}
            className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 py-3 ${here ? 'border-fg text-fg' : 'border-transparent text-muted hover:text-fg'}`}
          >
            {t.label}
            {t.count ? <span className="rounded-full bg-warn/15 px-[7px] py-px text-[11px] font-semibold text-warn">{t.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
