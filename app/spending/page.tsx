'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IncomeExpenseBars } from '../../components/charts/IncomeExpenseBars';
import { ErrorBanner } from '../../components/ErrorBanner';
import { Stat } from '../../components/Stat';
import { TransactionTable } from '../../components/TransactionTable';
import { formatMoney, formatMonth, shiftMonth } from '../../lib/format';
import { useAccounts } from '../../lib/hooks/useAccounts';
import { useMonthParam } from '../../lib/hooks/useMonthParam';
import { useByCategory, useMonthly, useSummary } from '../../lib/hooks/useReports';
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
  const [month] = useMonthParam(today);
  // A pick belongs to its month, so switching months clears it.
  const [pick, setPick] = useState<{ month: string; key: string } | null>(null);
  const selected = pick?.month === month ? pick.key : null;
  const setSelected = (key: string | null) => setPick(key ? { month, key } : null);
  const from = `${month}-01`;
  const end = lastDay(month);
  const spend = useByCategory(from, end, 'EXPENSE');
  const trend = useMonthly(`${shiftMonth(month, 1 - TREND_MONTHS)}-01`, end);
  const data = spend.data ?? [];
  // Net of refunds; a category with more refunded than spent shows as money back.
  const total = data.reduce((s, d) => s + d.total, 0);
  const uncategorized = data.find((d) => d.categoryId == null);
  const before = useSummary(shiftMonth(month, -1));
  const prev = before.data?.expenses;
  const change = prev ? total - prev : null;

  return (
    <section className="space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight">{formatMonth(month)}</h1>

      {spend.error && <ErrorBanner error={spend.error} />}
      {data.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3">
          <Stat
            label={`Spent in ${formatMonth(month).split(' ')[0]}`}
            note={
              change == null ? undefined : (
                <span className={change > 0 ? 'text-warn' : 'text-good'}>
                  {formatMoney(Math.abs(change))} ({Math.abs((change / prev!) * 100).toFixed(1)}%) {change > 0 ? 'more' : 'less'} than{' '}
                  {formatMonth(shiftMonth(month, -1)).split(' ')[0]}
                </span>
              )
            }
          >
            {formatMoney(total)}
          </Stat>
          {uncategorized && (
            <div className="flex flex-col justify-center gap-2 rounded-2xl border border-warn/40 bg-warn/10 px-6 py-5 text-sm">
              <span>{formatMoney(uncategorized.total)} of this month isn&apos;t categorized yet.</span>
              <Link href="/spending/categorize" className="font-medium text-accent hover:underline">
                Categorize by merchant
              </Link>
            </div>
          )}
        </div>
      )}

      {spend.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !data.length ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
          No spending in {formatMonth(month)}.{' '}
          <Link href="/spending/import" className="underline">
            Import a bank or card statement
          </Link>{' '}
          to see where it went.
        </p>
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <section aria-labelledby="cat-h" className="flex-[1_1_340px] space-y-3 rounded-2xl border border-line bg-surface p-5">
            <div>
              <h2 id="cat-h" className="text-base font-semibold">
                By category
              </h2>
              <p className="text-[13px] text-muted">Pick one to see its purchases</p>
            </div>
            <Breakdown data={data} selected={selected} onSelect={setSelected} />
          </section>
          <div className="min-w-0 flex-[2_1_480px]">
            {selected ? (
              <Purchases from={from} to={end} category={selected} name={data.find((d) => key(d) === selected)?.categoryName ?? ''} />
            ) : (
              <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
                Pick a category to list its purchases.
              </p>
            )}
          </div>
        </div>
      )}

      {trend.data?.some((m) => m.income || m.expenses) && (
        <section aria-labelledby="trend-heading" className="space-y-3 rounded-2xl border border-line bg-surface p-6">
          <h2 id="trend-heading" className="text-base font-semibold">
            Income and spending · last {TREND_MONTHS} months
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
function Breakdown({ data, selected, onSelect }: { data: CategoryTotal[]; selected: string | null; onSelect: (k: string | null) => void }) {
  // Shares are of what the pie shows: categories with spending left after refunds.
  const spent = data.reduce((s, d) => s + Math.max(d.total, 0), 0);
  const max = Math.max(...data.map((d) => d.total), 1);
  return (
    <table aria-label="All categories" className="w-full text-sm">
      <thead className="sr-only">
        <tr>
          <th>Category</th>
          <th>Spent</th>
          <th>Share</th>
        </tr>
      </thead>
      <tbody>
        {data.map((d) => {
          const here = selected === key(d);
          const none = d.categoryId == null;
          return (
            <tr key={key(d)} className={here ? 'bg-raised' : ''}>
              <td className="py-1.5 pl-2">
                <button
                  onClick={() => onSelect(here ? null : key(d))}
                  aria-pressed={here}
                  className={`w-full py-1 text-left hover:text-accent ${here ? 'font-semibold' : ''}`}
                >
                  {d.categoryName}
                </button>
                <div className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${here ? 'bg-accent' : none ? 'bg-warn' : 'bg-accent/50'}`}
                    style={{
                      width: `${Math.max(0, Math.round((d.total / max) * 100))}%`,
                    }}
                  />
                </div>
              </td>
              <td className="py-1.5 pl-3 text-right align-top font-medium">{d.total < 0 ? `${formatMoney(-d.total)} back` : formatMoney(d.total)}</td>
              <td className="py-1.5 pr-2 pl-3 text-right align-top text-muted">{d.total > 0 ? `${((d.total / spent) * 100).toFixed(1)}%` : '—'}</td>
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
  const list = useTransactions({
    from,
    to,
    size: 200,
    ...(none ? { uncategorized: true } : { categoryId: category }),
  });
  const { data: accounts = [] } = useAccounts();
  const cards = new Set(accounts.filter((a) => a.type === 'CREDIT_CARD').map((a) => a.id));
  const rows = (list.data?.content ?? []).filter((t) => t.type === 'EXPENSE' || !none || cards.has(t.accountId));

  return (
    <section aria-label={`${name} purchases`} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h3 className="text-base font-semibold">
        {name}{' '}
        <span className="font-normal text-muted">
          · {rows.length} {rows.length === 1 ? 'transaction' : 'transactions'}
        </span>
      </h3>
      {list.error && <ErrorBanner error={list.error} />}
      <TransactionTable label={`${name} transactions`} rows={rows} />
    </section>
  );
}
