'use client';

import { useState } from 'react';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { MonthSwitcher } from '../../../components/MonthSwitcher';
import { TransactionTable } from '../../../components/TransactionTable';
import { formatMoney, isoDate } from '../../../lib/format';
import { useAccounts } from '../../../lib/hooks/useAccounts';
import { useCategories } from '../../../lib/hooks/useCategories';
import { useMonthParam } from '../../../lib/hooks/useMonthParam';
import { useToday } from '../../../lib/hooks/useToday';
import { useTransactions } from '../../../lib/hooks/useTransactions';

const inputClass = 'rounded border border-black/20 bg-transparent px-2 py-1.5 text-sm dark:border-white/20';
/** The category filter's value for "no category". */
const NONE = 'none';

/** Every transaction in the month: filter by account, category or text, and re-file any of them. */
export default function TransactionsPage() {
  const today = useToday();
  return today ? <Transactions today={today} /> : null;
}

function Transactions({ today }: { today: string }) {
  const [month, setMonth] = useMonthParam(today);
  const [accountId, setAccountId] = useState('');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const [y, m] = month.split('-').map(Number);
  const list = useTransactions({
    from: `${month}-01`,
    to: isoDate(new Date(y, m, 0)),
    accountId: accountId || undefined,
    ...(category === NONE ? { uncategorized: true } : { categoryId: category || undefined }),
    q: q.trim() || undefined,
    size: 200,
  });
  const rows = list.data?.content ?? [];
  const out = rows.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const into = rows.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);

  return (
    <section className="space-y-4">
      <MonthSwitcher month={month} onChange={setMonth} />
      <div className="flex flex-wrap gap-2">
        <input aria-label="Search" placeholder="Search descriptions" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputClass} min-w-56 flex-1`} />
        <select aria-label="Account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
          <option value="">All categories</option>
          <option value={NONE}>Uncategorized</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.kind === 'INCOME' ? ' (income)' : ''}
            </option>
          ))}
        </select>
      </div>
      {list.error && <ErrorBanner error={list.error} />}
      {list.isPending ? (
        <p className="text-sm opacity-70">Loading…</p>
      ) : !rows.length ? (
        <EmptyState message="No transactions match." />
      ) : (
        <>
          <p className="text-sm opacity-70">
            {rows.length} {rows.length === 1 ? 'transaction' : 'transactions'} · {formatMoney(out)} out · {formatMoney(into)} in
            {list.data && list.data.totalElements > rows.length && ` · showing the newest ${rows.length} of ${list.data.totalElements}`}
          </p>
          <TransactionTable label="Transactions" rows={rows} />
        </>
      )}
    </section>
  );
}
