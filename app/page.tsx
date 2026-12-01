'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ErrorBanner } from '../components/ErrorBanner';
import { MoneyText } from '../components/MoneyText';
import { MonthSwitcher } from '../components/MonthSwitcher';
import { getNotificationStatus } from '../lib/api/notifications';
import { dueDate, dueText, isOverdue, paidChange, toInput } from '../lib/bills';
import { formatMoney, formatMonth, formatShortDate, isoDate, shiftMonth } from '../lib/format';
import { useAccounts } from '../lib/hooks/useAccounts';
import { useMerchants } from '../lib/hooks/useCategoryRules';
import { useMonthParam, withMonth } from '../lib/hooks/useMonthParam';
import { useMonth, useUpdateMonthItem } from '../lib/hooks/useMonths';
import { useByCategory, useSummary } from '../lib/hooks/useReports';
import { useToday } from '../lib/hooks/useToday';
import type { Account, Month, MonthItem } from '../lib/types';

/** Bills due within this many days are shown on Home; the rest wait on the Bills page. */
const DUE_SOON_DAYS = 7;
/** An account with no transaction this recent probably needs a statement imported. */
const STALE_DAYS = 30;

const cardClass = 'space-y-3 rounded-lg border border-black/10 p-4 text-sm dark:border-white/15';
const linkClass = 'text-sm opacity-70 hover:underline hover:opacity-100';

/** The one place to check in: what to pay, what's left, where money went, and what needs doing. */
export default function HomePage() {
  const today = useToday();
  return today ? <Home today={today} /> : null;
}

function Home({ today }: { today: string }) {
  const [month, setMonth] = useMonthParam(today);
  const plan = useMonth(month);
  const accounts = useAccounts();
  const merchants = useMerchants();
  const status = useQuery({ queryKey: ['notifications', 'status'], queryFn: getNotificationStatus });
  const params = useSearchParams();
  const link = (href: string) => withMonth(href, params);

  const todo = [
    ...missingBalances(plan.data).map((name) => ({ key: `balance-${name}`, href: link('/bills'), text: `Enter ${name}'s starting balance for ${formatMonth(month)}` })),
    ...(merchants.data?.length
      ? [{ key: 'categorize', href: '/spending/categorize', text: `Categorize ${merchants.data.length} ${merchants.data.length === 1 ? 'merchant' : 'merchants'}` }]
      : []),
    ...staleAccounts(accounts.data ?? [], today).map((a) => ({
      key: `import-${a.id}`,
      href: '/spending/import',
      text: `Import ${a.name}'s statement (${a.lastTransactionOn ? `latest transaction ${formatShortDate(a.lastTransactionOn)}` : 'nothing imported yet'})`,
    })),
    ...(status.data && !status.data.enabled ? [{ key: 'discord', href: '/settings/notifications', text: 'Set up Discord bill reminders' }] : []),
  ];

  return (
    <section className="space-y-6">
      <MonthSwitcher month={month} onChange={setMonth} />
      {(plan.error ?? accounts.error) && <ErrorBanner error={(plan.error ?? accounts.error)!} />}

      {todo.length > 0 && (
        <div className={cardClass}>
          <h2 className="font-semibold">To do</h2>
          <ul className="space-y-1.5">
            {todo.map((t) => (
              <li key={t.key}>
                <Link href={t.href} className="hover:underline">
                  → {t.text}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {plan.data && <BillsDue plan={plan.data} today={today} allHref={link('/bills')} />}
        {plan.data && <MonthEnd plan={plan.data} billsHref={link('/bills')} />}
        <Spending month={month} href={link('/spending')} />
      </div>
    </section>
  );
}

/** Payment accounts used this month that have no starting balance yet, so their forecast is off. */
function missingBalances(plan: Month | undefined) {
  return (plan?.accounts ?? []).filter((a) => a.startingBalance == null).map((a) => a.accountName);
}

function staleAccounts(accounts: Account[], today: string) {
  const cutoff = isoDate(new Date(new Date(`${today}T00:00`).getTime() - STALE_DAYS * 86_400_000));
  return accounts.filter((a) => (a.type === 'CHECKING' || a.type === 'CREDIT_CARD') && (!a.lastTransactionOn || a.lastTransactionOn < cutoff));
}

/**
 * This month's unpaid bills that are overdue or due within a week, with a Paid tick. For a month other
 * than this one, every unpaid bill.
 */
function BillsDue({ plan, today, allHref }: { plan: Month; today: string; allHref: string }) {
  const update = useUpdateMonthItem(plan.month);
  const current = plan.month === today.slice(0, 7);
  const horizon = isoDate(new Date(new Date(`${today}T00:00`).getTime() + DUE_SOON_DAYS * 86_400_000));
  const due = plan.items
    .filter((b) => b.kind !== 'INCOME' && b.status === 'PENDING' && b.amount != null)
    .filter((b) => !current || (b.billingDay != null && dueDate(plan.month, b.billingDay) <= horizon));

  return (
    <div className={cardClass}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{current ? `Bills due in the next ${DUE_SOON_DAYS} days` : 'Unpaid bills'}</h2>
        <Link href={allHref} className={linkClass}>
          All bills
        </Link>
      </div>
      {update.error && <ErrorBanner error={update.error} />}
      {due.length === 0 ? (
        <p className="opacity-70">Nothing due. {plan.unpaidCount > 0 && `${plan.unpaidCount} unpaid later this month.`}</p>
      ) : (
        <ul aria-label="Bills due" className="divide-y divide-black/5 dark:divide-white/10">
          {due.map((b) => (
            <DueRow key={b.id} b={b} plan={plan} today={today} onPaid={() => update.mutate({ id: b.id, body: toInput(b, paidChange(b, true, today)) })} />
          ))}
        </ul>
      )}
      <p className="text-xs opacity-60">
        {plan.unpaidCount} unpaid · {formatMoney(plan.unpaidTotal)} left to pay in {formatMonth(plan.month)}
      </p>
    </div>
  );
}

function DueRow({ b, plan, today, onPaid }: { b: MonthItem; plan: Month; today: string; onPaid: () => void }) {
  const overdue = isOverdue(b, plan.month, today);
  return (
    <li className="flex items-center gap-3 py-2">
      <input type="checkbox" aria-label={`${b.name} paid`} onChange={onPaid} />
      <span className="min-w-0 flex-1 truncate">
        {b.name}
        <span className="block text-xs opacity-60">
          {b.accountName}
          {b.scheduledOn && ` · scheduled ${formatShortDate(b.scheduledOn)}`}
        </span>
      </span>
      <span className={`whitespace-nowrap text-xs ${overdue ? 'font-medium text-red-700 dark:text-red-400' : 'opacity-70'}`}>{dueText(b, plan.month, today)}</span>
      <span className="w-24 text-right">
        <MoneyText value={b.amount ?? 0} />
      </span>
    </li>
  );
}

/** What each payment account should have left after this month's pay and bills. */
function MonthEnd({ plan, billsHref }: { plan: Month; billsHref: string }) {
  return (
    <div className={cardClass}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Left at month end</h2>
        <Link href={billsHref} className={linkClass}>
          Balances
        </Link>
      </div>
      {plan.accounts.length === 0 ? (
        <p className="opacity-70">No bills or pay planned yet.</p>
      ) : (
        <ul className="space-y-2">
          {plan.accounts.map((a) => (
            <li key={a.accountId} className="flex items-baseline justify-between gap-4">
              <span>
                {a.accountName}
                <span className="block text-xs opacity-60">
                  {a.startingBalance == null ? 'no starting balance yet' : `${formatMoney(a.startingBalance)} + ${formatMoney(a.income)} pay − ${formatMoney(a.expenses)} bills`}
                </span>
              </span>
              <span className="text-base font-semibold">
                <MoneyText value={a.remaining} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Spending so far against last month, and where most of it went. */
function Spending({ month, href }: { month: string; href: string }) {
  const now = useSummary(month);
  const before = useSummary(shiftMonth(month, -1));
  const [y, m] = month.split('-').map(Number);
  const top = useByCategory(`${month}-01`, isoDate(new Date(y, m, 0)), 'EXPENSE');
  const categories = (top.data ?? []).filter((c) => c.total > 0).slice(0, 3);
  const change = now.data && before.data && before.data.expenses > 0 ? (now.data.expenses - before.data.expenses) / before.data.expenses : null;

  return (
    <div className={cardClass}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Spending</h2>
        <Link href={href} className={linkClass}>
          Breakdown
        </Link>
      </div>
      {now.data && (
        <p>
          <span className="text-2xl font-semibold tabular-nums">{formatMoney(now.data.expenses)}</span>
          {change != null && (
            <span className="ml-2 opacity-70">
              {Math.abs(change * 100).toFixed(0)}% {change > 0 ? 'more' : 'less'} than {formatMonth(shiftMonth(month, -1))}
            </span>
          )}
        </p>
      )}
      {categories.length > 0 && (
        <ul className="space-y-1">
          {categories.map((c) => (
            <li key={c.categoryId ?? 'none'} className="flex justify-between">
              <span>{c.categoryName}</span>
              <span className="tabular-nums">{formatMoney(c.total)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
