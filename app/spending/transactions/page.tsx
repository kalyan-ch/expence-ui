'use client';

import { useState } from 'react';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { Stat } from '../../../components/Stat';
import { TransactionTable } from '../../../components/TransactionTable';
import { formatMoney, formatMonth, isoDate } from '../../../lib/format';
import { useAccounts } from '../../../lib/hooks/useAccounts';
import { useCategories } from '../../../lib/hooks/useCategories';
import { useMonthParam } from '../../../lib/hooks/useMonthParam';
import { useToday } from '../../../lib/hooks/useToday';
import { useTransactions } from '../../../lib/hooks/useTransactions';

const inputClass = 'h-10 rounded-[10px] border border-line bg-bg px-3 text-sm';
/** The category filter's value for "no category". */
const NONE = 'none';

/** Every transaction in the month: filter by account, category or text, and re-file any of them. */
export default function TransactionsPage() {
  const today = useToday();
  return today ? <Transactions today={today} /> : null;
}

function Transactions({ today }: { today: string }) {
  const [month] = useMonthParam(today);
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
  const loose = rows.filter((t) => t.type !== 'TRANSFER' && !t.categoryId).length;

  return (
    <section className="space-y-4">
      <h1 className="text-[28px] font-bold tracking-tight">{formatMonth(month)}</h1>
      <div className="flex flex-wrap gap-2 rounded-2xl border border-line bg-surface p-3">
        <input
          aria-label="Search"
          placeholder="Search descriptions"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${inputClass} min-w-56 flex-1`}
        />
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
        <p className="text-sm text-muted">Loading…</p>
      ) : !rows.length ? (
        <p className="text-sm text-muted">No transactions match.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Transactions">{rows.length}</Stat>
            <Stat label="Out">{formatMoney(out)}</Stat>
            <Stat label="In" tone="text-good">
              {formatMoney(into)}
            </Stat>
            <Stat label="Uncategorized" tone={loose ? 'text-warn' : ''}>
              {loose}
            </Stat>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-2 sm:p-4">
            <TransactionTable label="Transactions" rows={rows} />
          </div>
          <p className="text-[13px] text-muted">
            {list.data && list.data.totalElements > rows.length ? `Showing the newest ${rows.length} of ${list.data.totalElements}. ` : ''}
            Changing a category files just that transaction; to file every one from a merchant, use Categorize.
          </p>
        </>
      )}
    </section>
  );
}
