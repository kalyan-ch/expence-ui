'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MoneyText } from '../../components/MoneyText';
import { PageHeader, primaryButton, secondaryButton } from '../../components/PageHeader';
import { Stat } from '../../components/Stat';
import { ApiError } from '../../lib/api/client';
import { formatSchedule, formatShortDate, isoDate, TYPE_LABEL } from '../../lib/format';
import { useAccounts, useCreateAccount, useDeleteAccount, useUpdateAccount } from '../../lib/hooks/useAccounts';
import { useRecurringItems } from '../../lib/hooks/useRecurringItems';
import { useToday } from '../../lib/hooks/useToday';
import type { Account, RecurringItem } from '../../lib/types';
import { AccountDialog } from './AccountDialog';

const STALE_DAYS = 35;
const card = 'rounded-2xl border border-line bg-surface p-5';

/** Bank accounts first, then cards: card statements are imported into their own accounts. */
export default function AccountsPage() {
  const today = useToday();
  const { data: accounts, isPending, error } = useAccounts();
  const { data: recurring = [] } = useRecurringItems();
  const create = useCreateAccount();
  const update = useUpdateAccount();
  const remove = useDeleteAccount();

  const [dialog, setDialog] = useState<{ account?: Account } | null>(null);
  const [confirm, setConfirm] = useState<Account | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const banks = accounts?.filter((a) => a.type !== 'CREDIT_CARD') ?? [];
  const cards = accounts?.filter((a) => a.type === 'CREDIT_CARD') ?? [];
  const inBanks = banks.reduce((s, a) => s + a.balance, 0);
  const owed = cards.reduce((s, a) => s + Math.max(0, -a.balance), 0);
  const staleBefore = today ? isoDate(new Date(Date.parse(today) - STALE_DAYS * 864e5)) : '';
  const actions = {
    onEdit: (a: Account) => setDialog({ account: a }),
    onDelete: (a: Account) => {
      setDeleteError(null);
      setConfirm(a);
    },
  };

  return (
    <section>
      <PageHeader
        title="Accounts"
        subtitle="Balances, plus each account's monthly schedule: pay in, bills out, card due days. Bills builds each month from these."
        action={
          <>
            <Link href="/spending/import" className={secondaryButton}>
              Import statement
            </Link>
            <button onClick={() => setDialog({})} className={primaryButton}>
              <span aria-hidden="true">+</span> New account
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner error={error} />
        </div>
      )}

      {isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !accounts?.length ? (
        <p className="text-sm text-muted">No accounts yet. Create one to get started.</p>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
            <Stat label="Net worth (tracked)">
              <MoneyText value={inBanks - owed} />
            </Stat>
            <Stat label="In bank accounts" note={`${banks.length} ${banks.length === 1 ? 'account' : 'accounts'}`}>
              <MoneyText value={inBanks} />
            </Stat>
            <Stat label="Owed on cards" note={`${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`}>
              <MoneyText value={owed} />
            </Stat>
          </div>

          {banks.length > 0 && (
            <Group title="Bank accounts">
              {banks.map((a) => (
                <BankCard key={a.id} account={a} recurring={recurring} {...actions} />
              ))}
            </Group>
          )}
          {cards.length > 0 && (
            <Group title="Credit cards">
              {cards.map((a) => (
                <CardCard key={a.id} account={a} recurring={recurring} stale={!a.lastTransactionOn || a.lastTransactionOn < staleBefore} {...actions} />
              ))}
            </Group>
          )}
        </div>
      )}

      {dialog && (
        <AccountDialog
          account={dialog.account}
          onClose={() => setDialog(null)}
          onSubmit={(body) => (dialog.account ? update.mutateAsync({ id: dialog.account.id, body }) : create.mutateAsync(body))}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title="Delete account"
          message={`Delete “${confirm.name}”? This cannot be undone.`}
          busy={remove.isPending}
          error={deleteError}
          onConfirm={async () => {
            setDeleteError(null);
            try {
              await remove.mutateAsync(confirm.id);
              setConfirm(null);
            } catch (err) {
              setDeleteError(err instanceof ApiError ? err.message : 'Something went wrong');
            }
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="grid gap-3 md:grid-cols-2">{children}</div>
    </section>
  );
}

interface CardProps {
  account: Account;
  recurring: RecurringItem[];
  onEdit: (a: Account) => void;
  onDelete: (a: Account) => void;
}

function Shell({ account: a, onEdit, onDelete, children }: Omit<CardProps, 'recurring'> & { children: React.ReactNode }) {
  return (
    <article aria-label={a.name} className={`${card} space-y-3`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/accounts/${a.id}`} className="text-[15px] font-semibold hover:text-accent hover:underline">
            {a.name}
          </Link>
          <p className="text-[13px] text-muted">{TYPE_LABEL[a.type]}</p>
        </div>
        <div className="flex text-[13px]">
          <button onClick={() => onEdit(a)} aria-label={`Edit ${a.name}`} className="rounded px-2 py-1 text-muted hover:bg-raised hover:text-fg">
            Edit
          </button>
          <button onClick={() => onDelete(a)} aria-label={`Delete ${a.name}`} className="rounded px-2 py-1 text-muted hover:bg-raised hover:text-red-600">
            Delete
          </button>
        </div>
      </div>
      {children}
    </article>
  );
}

function BankCard(props: CardProps) {
  const { account: a, recurring } = props;
  const bills = recurring.filter((r) => r.active && r.accountId === a.id && r.kind !== 'INCOME');
  const pay = recurring.filter((r) => r.active && r.accountId === a.id && r.kind === 'INCOME');
  return (
    <Shell {...props}>
      <p className="text-2xl font-semibold tracking-tight">
        <MoneyText value={a.balance} />
      </p>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
        {a.paymentAccount && (
          <div>
            <dt className="sr-only">Bills</dt>
            <dd>Pays {bills.length} {bills.length === 1 ? 'bill' : 'bills'}</dd>
          </div>
        )}
        {pay.map((p) => (
          <div key={p.id}>
            <dt className="sr-only">Pay</dt>
            <dd>
              {p.name} · {formatSchedule(p).toLowerCase()}
            </dd>
          </div>
        ))}
        <div>
          <dt className="inline">Opening </dt>
          <dd className="inline">
            <MoneyText value={a.openingBalance} />
          </dd>
        </div>
        <div>
          <dt className="inline">Updated </dt>
          <dd className="inline">{a.lastTransactionOn ? formatShortDate(a.lastTransactionOn) : 'never'}</dd>
        </div>
      </dl>
    </Shell>
  );
}

function CardCard(props: CardProps & { stale: boolean }) {
  const { account: a, recurring, stale } = props;
  const payment = recurring.find((r) => r.active && r.cardAccountId === a.id);
  return (
    <Shell {...props}>
      <div className="flex items-end justify-between gap-4">
        <dl className="space-y-1 text-[13px]">
          <div className="text-muted">
            {payment ? (
              <>
                <dt className="inline">Due </dt>
                <dd className="inline">
                  {formatSchedule(payment).toLowerCase()} · paid from {payment.accountName}
                </dd>
              </>
            ) : (
              <dd>No payment set up</dd>
            )}
          </div>
          <div className={stale ? 'text-warn' : 'text-muted'}>
            <dt className="inline">Latest transaction </dt>
            <dd className="inline">{a.lastTransactionOn ? formatShortDate(a.lastTransactionOn) : 'none yet'}</dd>
            {stale && <span> · import a statement</span>}
          </div>
        </dl>
        <div className="text-right">
          <p className="text-xs text-muted">Owed</p>
          <p className="text-xl font-semibold">
            <MoneyText value={Math.max(0, -a.balance)} />
          </p>
        </div>
      </div>
    </Shell>
  );
}
