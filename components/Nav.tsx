'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { withMonth } from '../lib/hooks/useMonthParam';

/** Each item is a section: it stays highlighted on every page inside it, and its tabs pick the page. */
const NAV = [
  { href: '/', label: 'Home' },
  { href: '/bills', label: 'Bills' },
  { href: '/spending', label: 'Spending' },
  { href: '/accounts', label: 'Accounts' },
];

const inSection = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

export function Nav() {
  const path = usePathname();
  const params = useSearchParams();
  const link = (href: string, here: boolean) =>
    `rounded px-3 py-1.5 ${here ? 'bg-black/10 font-medium dark:bg-white/15' : 'opacity-70 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10'}`;
  const settings = inSection(path, '/settings');
  return (
    <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-4">
      <Link href="/" className="font-semibold">
        Expence
      </Link>
      <ul className="flex gap-1 text-sm">
        {NAV.map(({ href, label }) => {
          const here = inSection(path, href);
          return (
            <li key={href}>
              <Link href={withMonth(href, params)} aria-current={here ? 'page' : undefined} className={link(href, here)}>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/settings/categories" aria-label="Settings" aria-current={settings ? 'page' : undefined} className={`ml-auto text-lg ${link('/settings', settings)}`}>
        ⚙
      </Link>
    </nav>
  );
}
