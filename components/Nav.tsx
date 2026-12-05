'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAccounts } from '../lib/hooks/useAccounts';
import { withMonth } from '../lib/hooks/useMonthParam';
import { GlobalMonth } from './MonthSwitcher';

/** Each item is a section: it stays highlighted on every page inside it, and its tabs pick the page. */
const NAV = [
  { href: '/', label: 'Home', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { href: '/bills', label: 'Bills', icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  { href: '/spending', label: 'Spending', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  { href: '/accounts', label: 'Accounts', icon: 'M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18' },
];
const GEAR = 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1';

const inSection = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
const itemClass = (here: boolean) =>
  `flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 ${here ? 'bg-raised text-fg' : 'text-muted hover:bg-raised/60 hover:text-fg'}`;

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Sidebar on wide screens; on phones it folds into a header with the sections in a scrolling row. */
export function Nav() {
  const path = usePathname();
  const params = useSearchParams();
  const settings = inSection(path, '/settings');
  return (
    <nav
      aria-label="Main"
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-3 border-b border-line bg-sidebar px-3.5 py-4 text-sm font-medium md:sticky md:top-0 md:h-screen md:w-60 md:flex-col md:flex-nowrap md:items-stretch md:gap-1 md:overflow-y-auto md:border-r md:border-b-0 md:pt-5 md:pb-6"
    >
      <Link href={withMonth('/', params)} className="order-1 flex items-center gap-2.5 px-2.5 text-[17px] font-bold md:pb-4">
        <span aria-hidden="true" className="flex size-[26px] items-center justify-center rounded-[7px] bg-accent text-sm font-extrabold text-accent-ink">
          E
        </span>
        Expence
      </Link>
      <div className="order-2 ml-auto md:mb-3.5 md:ml-0">
        <GlobalMonth />
      </div>
      <ul className="order-4 flex w-full gap-1 overflow-x-auto md:order-3 md:flex-col md:overflow-visible">
        {NAV.map(({ href, label, icon }) => {
          const here = inSection(path, href);
          return (
            <li key={href}>
              <Link href={withMonth(href, params)} aria-current={here ? 'page' : undefined} className={itemClass(here)}>
                <Icon d={icon} />
                {label}
              </Link>
              {href === '/accounts' && here && <AccountLinks path={path} />}
            </li>
          );
        })}
      </ul>
      <Link
        href="/settings/categories"
        aria-label="Settings"
        aria-current={settings ? 'page' : undefined}
        className={`order-3 md:order-4 md:mt-auto ${itemClass(settings)}`}
      >
        <Icon d={GEAR} />
        <span className="hidden md:inline">Settings</span>
      </Link>
    </nav>
  );
}

/** Under Accounts, while in that section: one link per account. Wide screens only. */
function AccountLinks({ path }: { path: string }) {
  const { data = [] } = useAccounts();
  if (!data.length) return null;
  return (
    <ul aria-label="Accounts" className="mt-0.5 hidden flex-col gap-0.5 pl-[42px] text-[13px] md:flex">
      {data.map((a) => {
        const href = `/accounts/${a.id}`;
        return (
          <li key={a.id}>
            <Link href={href} aria-current={path === href ? 'page' : undefined} className={`block truncate py-1.5 ${path === href ? 'text-fg' : 'text-muted hover:text-fg'}`}>
              {a.name}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
