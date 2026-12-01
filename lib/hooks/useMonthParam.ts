'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * The month a page shows, kept in the URL (`?month=2026-11`) so it carries across pages and can be linked.
 * No parameter means this month, which also keeps the URL clean.
 */
export function useMonthParam(today: string): [string, (month: string) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const asked = params.get('month') ?? '';
  const thisMonth = today.slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(asked) ? asked : thisMonth;
  const set = (m: string) => router.replace(m === thisMonth ? path : `${path}?month=${m}`, { scroll: false });
  return [month, set];
}

/** Adds the current `?month=` to a link, so moving between pages keeps the month. */
export function withMonth(href: string, params: URLSearchParams) {
  const month = params.get('month');
  return month ? `${href}?month=${month}` : href;
}
