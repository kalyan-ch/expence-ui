'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { AccountSchedule } from '../../../components/AccountSchedule';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { MoneyText } from '../../../components/MoneyText';
import { PageHeader, primaryButton, secondaryButton } from '../../../components/PageHeader';
import { Stat } from '../../../components/Stat';
import { TransactionTable } from '../../../components/TransactionTable';
import { getAccount } from '../../../lib/api/accounts';
import { dueDate } from '../../../lib/bills';
import { formatMoney, formatMonth, formatShortDate, TYPE_LABEL } from '../../../lib/format';
import { useUpdateAccount } from '../../../lib/hooks/useAccounts';
import { useMonthParam } from '../../../lib/hooks/useMonthParam';
import { useMonth } from '../../../lib/hooks/useMonths';
import { useRecurringItems } from '../../../lib/hooks/useRecurringItems';
import { useToday } from '../../../lib/hooks/useToday';
import { useTransactions } from '../../../lib/hooks/useTransactions';
import type { Account, Month } from '../../../lib/types';
import { AccountDialog } from '../AccountDialog';

const RECENT = 20;

/** One account: where it stands, what it's scheduled to pay or receive each month, and its latest transactions. */
export function AccountDetail({ id }: { id: string }) {
  const today = useToday();
  const account = useQuery({ queryKey: ['accounts', id], queryFn: () => getAccount(id) });
  const update = useUpdateAccount();
  const [editing, setEditing] = useState(false);
  const a = account.data;

  if (account.error) return <ErrorBanner error={account.error} />;
  if (!a || !today) return <p className="text-sm text-muted">Loading…</p>;

  const meta = [
    TYPE_LABEL[a.type],
    a.type !== 'CREDIT_CARD' && `opening balance ${formatMoney(a.openingBalance)}`,
    a.lastTransactionOn ? `updated ${formatShortDate(a.lastTransactionOn)}` : 'nothing imported yet',
  ];

  return (
    <section className="space-y-7">
      <PageHeader
        title={a.name}
        subtitle={meta.filter(Boolean).join(' · ')}
        back={{ href: '/accounts', label: 'Accounts' }}
        action={
          <>
            <button onClick={() => setEditing(true)} className={secondaryButton}>
              Edit account
            </button>
            <Link href={`/spending/import?account=${a.id}`} className={primaryButton}>
              Import statement
            </Link>
          </>
        }
      />

      <Facts account={a} today={today} />
      <AccountSchedule account={a} />
      <Latest account={a} />

      {editing && <AccountDialog account={a} onClose={() => setEditing(false)} onSubmit={(body) => update.mutateAsync({ id: a.id, body })} />}
    </section>
  );
}

/**
 * The month's figures come from the Bills sheet. Fetching a month opens it, so it is only read once there are
 * recurring bills to fill it with, the same rule the Bills page follows.
 */
function Facts({ account: a, today }: { account: Account; today: string }) {
  const [month] = useMonthParam(today);
  const { data: recurring = [] } = useRecurringItems();
  const plan = useMonth(month, recurring.some((r) => r.active));
  const m = formatMonth(month).split(' ')[0];

  if (a.type === 'CREDIT_CARD') {
    const payments = recurring.filter((r) => r.cardAccountId === a.id && r.active);
    const items = plan.data?.items.filter((i) => i.cardAccountId === a.id) ?? [];
    const due = payments.find((r) => r.billingDay)?.billingDay;
    const thisMonth = items.reduce((s, i) => s + (i.amount ?? i.lastAmount ?? 0), 0);
    return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
        <Stat label="Owed now">
          <MoneyText value={Math.max(0, -a.balance)} />
        </Stat>
        <Stat label={`${m} payment`} note={items.length ? <Link href="/bills" className="text-accent hover:underline">Entered on Bills →</Link> : 'Not on this month’s bills'}>
          <MoneyText value={thisMonth} />
        </Stat>
        <Stat label="Next due" note={due ? `day ${due} of each month` : 'no due day set'}>
          {due ? formatShortDate(dueDate(nextDueMonth(today, due), due)) : '—'}
        </Stat>
        <Stat label="Paid from">{payments[0]?.accountName ?? '—'}</Stat>
      </div>
    );
  }

  if (!a.paymentAccount) {
    return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
        <Stat label="Balance">
          <MoneyText value={a.balance} />
        </Stat>
        <Stat label="Since opening" note={`from ${formatMoney(a.openingBalance)}`}>
          <MoneyText value={a.balance - a.openingBalance} />
        </Stat>
      </div>
    );
  }

  const row = plan.data?.accounts.find((r) => r.accountId === a.id);
  const totals = row && plan.data ? monthTotals(plan.data, a.id) : null;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
      <Stat label="Balance">
        <MoneyText value={a.balance} />
      </Stat>
      <Stat label={`${m} · pay in`} tone="text-good">
        +<MoneyText value={totals?.payIn ?? 0} />
      </Stat>
      <Stat label={`${m} · bills out`} note={totals ? `${totals.count} bills · ${formatMoney(totals.paid)} paid` : undefined}>
        −<MoneyText value={totals?.out ?? 0} />
      </Stat>
      <Stat
        label="Left at month end"
        note={
          <Link href="/bills" className="text-accent hover:underline">
            See these bills →
          </Link>
        }
      >
        <MoneyText value={(row?.startingBalance ?? 0) + (totals?.payIn ?? 0) - (totals?.out ?? 0)} />
      </Stat>
    </div>
  );
}

function monthTotals(plan: Month, accountId: string) {
  const own = plan.items.filter((i) => i.accountId === accountId);
  const est = (rows: typeof own) => rows.reduce((s, i) => s + (i.amount ?? i.lastAmount ?? 0), 0);
  const bills = own.filter((i) => i.kind !== 'INCOME');
  return {
    payIn: est(own.filter((i) => i.kind === 'INCOME')),
    out: est(bills),
    paid: est(bills.filter((i) => i.status === 'PAID')),
    count: bills.length,
  };
}

/** This month if the due day hasn't passed yet, else next month. */
function nextDueMonth(today: string, day: number) {
  const month = today.slice(0, 7);
  if (dueDate(month, day) >= today) return month;
  const [y, m] = month.split('-').map(Number);
  return `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, '0')}`;
}

function Latest({ account: a }: { account: Account }) {
  const list = useTransactions({ accountId: a.id, size: RECENT });
  const rows = list.data?.content ?? [];
  return (
    <section aria-labelledby="latest-h" className="space-y-3 rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-baseline justify-between">
        <h2 id="latest-h" className="text-base font-semibold">
          Latest transactions
        </h2>
        {list.data && list.data.totalElements > rows.length && (
          <Link href="/spending/transactions" className="text-[13px] text-accent hover:underline">
            All {list.data.totalElements} in Transactions →
          </Link>
        )}
      </div>
      {list.error && <ErrorBanner error={list.error} />}
      {rows.length ? (
        <TransactionTable label={`${a.name} transactions`} rows={rows} showAccount={false} />
      ) : (
        <p className="text-sm text-muted">No transactions yet. Import a statement to see them here.</p>
      )}
    </section>
  );
}
