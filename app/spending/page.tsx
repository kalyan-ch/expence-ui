'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CategoryDonut } from '../../components/charts/CategoryDonut';
import { IncomeExpenseBars } from '../../components/charts/IncomeExpenseBars';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MonthSwitcher } from '../../components/MonthSwitcher';
import { TransactionTable } from '../../components/TransactionTable';
import { formatMoney, formatMonth, shiftMonth } from '../../lib/format';
import { useAccounts } from '../../lib/hooks/useAccounts';
import { useMonthParam } from '../../lib/hooks/useMonthParam';
import { useByCategory, useMonthly } from '../../lib/hooks/useReports';
import { useToday } from '../../lib/hooks/useToday';
import { useTransactions } from '../../lib/hooks/useTransactions';
import type { CategoryTotal } from '../../lib/types';

/** The report's row for transactions with no category. */
const UNCATEGORIZED = 'uncategorized';
/** Months of income and spending shown in the trend, ending with the chosen month. */
const TREND_MONTHS = 6;

/** Where the month's money went: a pie by category, the purchases behind any one of them, and the trend. */
export default function SpendingPage() {
  const today = useToday();
  return today ? <Spending today={today} /> : null;
}

function Spending({ today }: { today: string }) {
  const [month, setMonth] = useMonthParam(today);
  const [selected, setSelected] = useState<string | null>(null);
  const from = `${month}-01`;
  const end = lastDay(month);
  const spend = useByCategory(from, end, 'EXPENSE');
  const trend = useMonthly(`${shiftMonth(month, 1 - TREND_MONTHS)}-01`, end);
  const data = spend.data ?? [];
  // Net of refunds; a category with more refunded than spent shows as money back.
  const total = data.reduce((s, d) => s + d.total, 0);
  const uncategorized = data.find((d) => d.categoryId == null);

  function go(m: string) {
    setMonth(m);
    setSelected(null);
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthSwitcher month={month} onChange={go} />
        {data.length > 0 && <span className="text-sm opacity-70">{formatMoney(total)} spent</span>}
      </div>

      {spend.error && <ErrorBanner error={spend.error} />}
      {uncategorized && (
        <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
          {formatMoney(uncategorized.total)} of this month isn&apos;t categorized yet.{' '}
          <Link href="/spending/categorize" className="font-medium underline">
            Categorize by merchant
          </Link>
        </p>
      )}

      {spend.isPending ? (
        <p className="text-sm opacity-70">Loading…</p>
      ) : !data.length ? (
        <p className="rounded-lg border border-dashed border-black/20 p-6 text-center text-sm opacity-80 dark:border-white/20">
          No spending in {formatMonth(month)}.{' '}
          <Link href="/spending/import" className="underline">
            Import a bank or card statement
          </Link>{' '}
          to see where it went.
        </p>
      ) : (
        <>
          <CategoryDonut title={`Spending by category, ${formatMonth(month)}`} data={data} />
          <Breakdown data={data} selected={selected} onSelect={setSelected} />
        </>
      )}

      {selected && <Purchases from={from} to={end} category={selected} name={data.find((d) => key(d) === selected)?.categoryName ?? ''} />}

      {trend.data?.some((m) => m.income || m.expenses) && (
        <section aria-labelledby="trend-heading" className="space-y-3">
          <h2 id="trend-heading" className="text-lg font-semibold">
            Last {TREND_MONTHS} months
          </h2>
          <IncomeExpenseBars title={`Income and spending, last ${TREND_MONTHS} months`} data={trend.data} />
        </section>
      )}
    </section>
  );
}

function lastDay(month: string) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

const key = (d: CategoryTotal) => d.categoryId ?? UNCATEGORIZED;

/** Every category, not just the pie's six slices; picking one lists its purchases below. */
function Breakdown({
  data,
  selected,
  onSelect,
}: {
  data: CategoryTotal[];
  selected: string | null;
  onSelect: (k: string | null) => void;
}) {
  // Shares are of what the pie shows: categories with spending left after refunds.
  const spent = data.reduce((s, d) => s + Math.max(d.total, 0), 0);
  return (
    <table aria-label="All categories" className="w-full text-sm">
      <thead className="border-b border-black/10 text-left text-xs uppercase tracking-wide opacity-60 dark:border-white/15">
        <tr>
          <th className="py-2">Category</th>
          <th className="py-2 text-right">Spent</th>
          <th className="py-2 text-right">Share</th>
        </tr>
      </thead>
      <tbody>
        {data.map((d) => {
          const here = selected === key(d);
          return (
            <tr key={key(d)} className={`border-b border-black/5 dark:border-white/10 ${here ? 'bg-black/5 dark:bg-white/10' : ''}`}>
              <td className="py-1">
                <button onClick={() => onSelect(here ? null : key(d))} aria-pressed={here} className="py-1 text-left hover:underline">
                  {d.categoryName}
                </button>
              </td>
              <td className="py-1 text-right tabular-nums">
                {d.total < 0 ? `${formatMoney(-d.total)} back` : formatMoney(d.total)}
              </td>
              <td className="py-1 text-right tabular-nums opacity-70">{d.total > 0 ? `${((d.total / spent) * 100).toFixed(1)}%` : '—'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * One category's purchases and refunds for the month, each re-filable. Uncategorised money in only counts
 * as a refund on a card; on checking it is income, so it isn't listed here.
 */
function Purchases({ from, to, category, name }: { from: string; to: string; category: string; name: string }) {
  const none = category === UNCATEGORIZED;
  const list = useTransactions({ from, to, size: 200, ...(none ? { uncategorized: true } : { categoryId: category }) });
  const { data: accounts = [] } = useAccounts();
  const cards = new Set(accounts.filter((a) => a.type === 'CREDIT_CARD').map((a) => a.id));
  const rows = (list.data?.content ?? []).filter((t) => t.type === 'EXPENSE' || !none || cards.has(t.accountId));

  return (
    <div className="space-y-2">
      <h3 className="font-semibold">
        {name} · {rows.length} {rows.length === 1 ? 'transaction' : 'transactions'}
      </h3>
      {list.error && <ErrorBanner error={list.error} />}
      <TransactionTable label={`${name} purchases`} rows={rows} />
    </div>
  );
}
