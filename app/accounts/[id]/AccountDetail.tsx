'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { MoneyText } from '../../../components/MoneyText';
import { PageHeader } from '../../../components/PageHeader';
import { TransactionTable } from '../../../components/TransactionTable';
import { getAccount } from '../../../lib/api/accounts';
import { formatMoney, formatSchedule, formatShortDate } from '../../../lib/format';
import { useRecurringItems } from '../../../lib/hooks/useRecurringItems';
import { useTransactions } from '../../../lib/hooks/useTransactions';

const RECENT = 50;

/** One account: its balance, how current its imports are, what pays it (for a card), and its latest transactions. */
export function AccountDetail({ id }: { id: string }) {
  const account = useQuery({ queryKey: ['accounts', id], queryFn: () => getAccount(id) });
  const { data: bills = [] } = useRecurringItems();
  const list = useTransactions({ accountId: id, size: RECENT });
  const a = account.data;
  const card = a?.type === 'CREDIT_CARD';
  const paidBy = bills.filter((b) => b.cardAccountId === id);
  const pays = bills.filter((b) => b.accountId === id && b.active);
  const rows = list.data?.content ?? [];

  if (account.error) return <ErrorBanner error={account.error} />;
  if (!a) return <p className="text-sm opacity-70">Loading…</p>;

  return (
    <section className="space-y-6">
      <PageHeader
        title={a.name}
        back={{ href: '/accounts', label: 'Accounts' }}
        action={
          <Link href={`/spending/import?account=${a.id}`} className="rounded bg-black px-3 py-2 text-sm text-white dark:bg-white dark:text-black">
            Import statement
          </Link>
        }
      />

      <dl className="grid gap-4 text-sm sm:grid-cols-3">
        <Fact label={card ? 'Balance (negative is owed)' : 'Balance'}>
          <MoneyText value={a.balance} />
        </Fact>
        <Fact label="Opening balance">{formatMoney(a.openingBalance)}</Fact>
        <Fact label="Latest transaction">{a.lastTransactionOn ? formatShortDate(a.lastTransactionOn) : 'Nothing imported yet'}</Fact>
      </dl>

      {card && (
        <p className="text-sm">
          {paidBy.length ? (
            paidBy.map((b) => (
              <span key={b.id} className="block">
                Paid by the <strong>{b.name}</strong> bill from {b.accountName}, {formatSchedule(b).toLowerCase()}.
              </span>
            ))
          ) : (
            <span className="opacity-70">No bill pays this card. Point a card payment bill at it on Bills → Recurring.</span>
          )}
        </p>
      )}
      {a.paymentAccount && pays.length > 0 && (
        <p className="text-sm opacity-80">
          Pays {pays.length} recurring {pays.length === 1 ? 'bill' : 'bills'}:{' '}
          {pays.map((b) => b.name).join(', ')}.
        </p>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Latest transactions</h2>
        {list.error && <ErrorBanner error={list.error} />}
        {rows.length ? (
          <TransactionTable label={`${a.name} transactions`} rows={rows} showAccount={false} />
        ) : (
          <EmptyState message="No transactions yet. Import a statement to see them here." />
        )}
        {list.data && list.data.totalElements > rows.length && (
          <Link href={`/spending/transactions`} className="text-sm opacity-70 hover:underline">
            See all {list.data.totalElements} on Spending → Transactions
          </Link>
        )}
      </section>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-black/10 p-3 dark:border-white/15">
      <dt className="opacity-70">{label}</dt>
      <dd className="mt-1 text-lg font-semibold">{children}</dd>
    </div>
  );
}
