'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ErrorBanner } from '../components/ErrorBanner';
import { MoneyText } from '../components/MoneyText';
import { Stat } from '../components/Stat';
import { accountColor } from '../lib/accountColor';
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
import { ExpenditureTrend } from './ExpenditureTrend';

/** Bills due within this many days are shown on Home; the rest wait on the Bills page. */
const DUE_SOON_DAYS = 7;
/** An account with no transaction this recent probably needs a statement imported. */
const STALE_DAYS = 30;

const panel = 'rounded-2xl border border-line bg-surface';
const linkClass = 'text-[13px] text-muted hover:text-fg';
const estimate = (b: MonthItem) => b.amount ?? b.lastAmount ?? 0;
const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

/** The one place to check in: what to pay, what's left, where money went, and what needs doing. */
export default function HomePage() {
  const today = useToday();
  return today ? <Home today={today} /> : null;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function Home({ today }: { today: string }) {
  const [month] = useMonthParam(today);
  const plan = useMonth(month);
  const accounts = useAccounts();
  const merchants = useMerchants();
  const status = useQuery({ queryKey: ['notifications', 'status'], queryFn: getNotificationStatus });
  const params = useSearchParams();
  const link = (href: string) => withMonth(href, params);
  const [y, m, d] = today.split('-').map(Number);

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
    <section className="space-y-7">
      <div className="space-y-1">
        <p className="text-sm text-muted">
          {dayFormatter.format(new Date(y, m - 1, d))}
          {month !== today.slice(0, 7) && ` · showing ${formatMonth(month)}`}
        </p>
        <h1 className="text-[30px] font-bold tracking-tight">{greeting()}</h1>
      </div>
      {(plan.error ?? accounts.error) && <ErrorBanner error={(plan.error ?? accounts.error)!} />}

      <Overview plan={plan.data} month={month} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          {plan.data && <BillsDue plan={plan.data} today={today} allHref={link('/bills')} />}
          <div className={`${panel} p-6`}>
            <ExpenditureTrend thisMonth={today.slice(0, 7)} />
          </div>
        </div>

        <aside className="flex flex-[1_1_320px] flex-col gap-5">
          {todo.length > 0 && (
            <section aria-labelledby="todo-h" className={`${panel} space-y-3 border-warn/40 p-5`}>
              <h2 id="todo-h" className="flex items-center gap-2 text-base font-semibold">
                To do <span className="rounded-full bg-warn/15 px-2 py-0.5 text-xs font-semibold text-warn">{todo.length}</span>
              </h2>
              <ul className="space-y-1">
                {todo.map((t) => (
                  <li key={t.key}>
                    <Link href={t.href} className="-mx-3 flex items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-sm hover:bg-raised">
                      <span>{t.text}</span>
                      <span aria-hidden="true" className="text-muted">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {plan.data && <MonthEnd plan={plan.data} billsHref={link('/bills')} />}
          <Spending month={month} href={link('/spending')} />
        </aside>
      </div>
    </section>
  );
}

/** The three numbers to check first: what's left, what's still to pay, and how spending is going. */
function Overview({ plan, month }: { plan: Month | undefined; month: string }) {
  const now = useSummary(month);
  const before = useSummary(shiftMonth(month, -1));
  const change = now.data && before.data && before.data.expenses > 0 ? (now.data.expenses - before.data.expenses) / before.data.expenses : null;
  const left = plan ? accountTotals(plan).reduce((s, a) => s + a.left, 0) : 0;
  const bills = plan?.items.filter((b) => b.kind !== 'INCOME') ?? [];
  const paid = bills.filter((b) => b.status === 'PAID').reduce((s, b) => s + estimate(b), 0);
  const name = formatMonth(month).split(' ')[0];
  return (
    <section aria-label="Overview" className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
      <Stat label="Left at month end" note="after pay and every bill">
        <MoneyText value={left} />
      </Stat>
      <Stat label={`Still to pay in ${name}`} note={`${plan?.unpaidCount ?? 0} bills · ${formatMoney(paid)} paid`}>
        <MoneyText value={plan?.unpaidTotal ?? 0} />
      </Stat>
      <Stat
        label={`Spent in ${name}`}
        note={
          change == null ? undefined : (
            <span className={change > 0 ? 'text-warn' : 'text-good'}>
              {Math.abs(change * 100).toFixed(0)}% {change > 0 ? 'more' : 'less'} than {formatMonth(shiftMonth(month, -1))}
            </span>
          )
        }
      >
        {now.data ? formatMoney(now.data.expenses) : '—'}
      </Stat>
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

/** Each account's month end, with blank bills counted at last month's amount, as on Bills. */
function accountTotals(plan: Month) {
  return plan.accounts.map((a) => {
    const own = plan.items.filter((b) => b.accountId === a.accountId);
    const payIn = own.filter((b) => b.kind === 'INCOME').reduce((s, b) => s + estimate(b), 0);
    const out = own.filter((b) => b.kind !== 'INCOME').reduce((s, b) => s + estimate(b), 0);
    return { ...a, payIn, out, left: (a.startingBalance ?? 0) + payIn - out };
  });
}

/**
 * This month's unpaid bills that are overdue or due within a week, with a Paid tick. For a month other
 * than this one, every unpaid bill.
 */
function BillsDue({ plan, today, allHref }: { plan: Month; today: string; allHref: string }) {
  const update = useUpdateMonthItem(plan.month);
  const current = plan.month === today.slice(0, 7);
  const horizon = isoDate(new Date(new Date(`${today}T00:00`).getTime() + DUE_SOON_DAYS * 86_400_000));
  const colors = new Map(plan.accounts.map((a, i) => [a.accountId, accountColor(i)]));
  const due = plan.items
    .filter((b) => b.kind !== 'INCOME' && b.status === 'PENDING' && b.amount != null)
    .filter((b) => !current || (b.billingDay != null && dueDate(plan.month, b.billingDay) <= horizon));

  return (
    <section aria-labelledby="due-h" className={`${panel} overflow-hidden`}>
      <div className="flex items-baseline justify-between px-6 pt-5 pb-3">
        <h2 id="due-h" className="text-base font-semibold">
          {current ? `Due in the next ${DUE_SOON_DAYS} days` : 'Unpaid bills'}
        </h2>
        <Link href={allHref} className={linkClass}>
          All bills →
        </Link>
      </div>
      {update.error && (
        <div className="px-6 pb-3">
          <ErrorBanner error={update.error} />
        </div>
      )}
      {due.length === 0 ? (
        <p className="border-t border-line px-6 py-4 text-sm text-muted">Nothing due.</p>
      ) : (
        <ul aria-label="Bills due">
          {due.map((b) => (
            <DueRow
              key={b.id}
              b={b}
              plan={plan}
              today={today}
              color={colors.get(b.accountId)}
              onPaid={() => update.mutate({ id: b.id, body: toInput(b, paidChange(b, true, today)) })}
            />
          ))}
        </ul>
      )}
      <p className="border-t border-line px-6 py-3 text-[13px] text-muted">
        {plan.unpaidCount} unpaid · {formatMoney(plan.unpaidTotal)} left to pay in {formatMonth(plan.month)}
      </p>
    </section>
  );
}

function DueRow({ b, plan, today, color, onPaid }: { b: MonthItem; plan: Month; today: string; color?: string; onPaid: () => void }) {
  const overdue = isOverdue(b, plan.month, today);
  return (
    <li className="flex items-center gap-3.5 border-t border-line px-6 py-3">
      <input type="checkbox" aria-label={`${b.name} paid`} onChange={onPaid} className="size-5 shrink-0 cursor-pointer accent-[var(--good)]" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-medium">{b.name}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ background: color }} />
          {b.accountName}
          {b.scheduledOn && ` · scheduled ${formatShortDate(b.scheduledOn)}`}
        </span>
      </span>
      <span className={`whitespace-nowrap text-[13px] ${overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted'}`}>{dueText(b, plan.month, today)}</span>
      <span className="w-24 text-right text-[15px] font-semibold">
        <MoneyText value={b.amount ?? 0} />
      </span>
    </li>
  );
}

/** What each payment account should have left after this month's pay and bills. */
function MonthEnd({ plan, billsHref }: { plan: Month; billsHref: string }) {
  return (
    <section aria-labelledby="left-h" className={`${panel} space-y-4 p-5`}>
      <div className="flex items-baseline justify-between">
        <h2 id="left-h" className="text-base font-semibold">
          Left at month end
        </h2>
        <Link href={billsHref} className={linkClass}>
          Balances →
        </Link>
      </div>
      {plan.accounts.length === 0 ? (
        <p className="text-sm text-muted">No bills or pay planned yet.</p>
      ) : (
        <ul className="space-y-3.5">
          {accountTotals(plan).map((a, i) => (
            <li key={a.accountId} className="space-y-1">
              <div className="flex items-baseline justify-between gap-4">
                <span className="flex items-center gap-2 text-sm">
                  <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: accountColor(i) }} />
                  {a.accountName}
                </span>
                <span className="text-[17px] font-semibold">
                  <MoneyText value={a.left} />
                </span>
              </div>
              <p className="text-xs text-muted">
                {a.startingBalance == null ? 'no starting balance yet' : `${formatMoney(a.startingBalance)} + ${formatMoney(a.payIn)} pay − ${formatMoney(a.out)} bills`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Where most of the month's spending went. */
function Spending({ month, href }: { month: string; href: string }) {
  const [y, m] = month.split('-').map(Number);
  const top = useByCategory(`${month}-01`, isoDate(new Date(y, m, 0)), 'EXPENSE');
  const categories = (top.data ?? []).filter((c) => c.total > 0).slice(0, 3);
  const max = categories[0]?.total ?? 1;

  return (
    <section aria-labelledby="spend-h" className={`${panel} space-y-3.5 p-5`}>
      <div className="flex items-baseline justify-between">
        <h2 id="spend-h" className="text-base font-semibold">
          Top spending · {formatMonth(month).split(' ')[0]}
        </h2>
        <Link href={href} className={linkClass}>
          Breakdown →
        </Link>
      </div>
      {categories.length === 0 ? (
        <p className="text-sm text-muted">No spending yet.</p>
      ) : (
        categories.map((c) => (
          <div key={c.categoryId ?? 'none'} className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span>{c.categoryName}</span>
              <span className="font-medium">{formatMoney(c.total)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((c.total / max) * 100)}%` }} />
            </div>
          </div>
        ))
      )}
    </section>
  );
}
