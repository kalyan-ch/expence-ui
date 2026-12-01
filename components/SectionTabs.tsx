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
    <nav aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-black/10 text-sm dark:border-white/15">
      {tabs.map((t) => {
        const here = path === t.href || (t.match ?? []).some((m) => path.startsWith(m));
        return (
          <Link
            key={t.href}
            href={withMonth(t.href, params)}
            aria-current={here ? 'page' : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 ${here ? 'border-current font-medium' : 'border-transparent opacity-70 hover:opacity-100'}`}
          >
            {t.label}
            {t.count ? <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-xs text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">{t.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
