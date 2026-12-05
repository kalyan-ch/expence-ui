'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { BillDialog, type BillValues } from '../../components/BillDialog';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MoneyInput } from '../../components/MoneyInput';
import { MoneyText } from '../../components/MoneyText';
import { accountColor } from '../../lib/accountColor';
import { ApiError } from '../../lib/api/client';
import type { MonthItemInput } from '../../lib/api/months';
import { dueDate, dueText, isOverdue, isPaid, paidChange, toInput } from '../../lib/bills';
import { formatMoney, formatMonth, formatShortDate } from '../../lib/format';
import { usePaymentAccounts } from '../../lib/hooks/useAccounts';
import { useMonthParam } from '../../lib/hooks/useMonthParam';
import { useAddMonthItem, useDeleteMonthItem, useMonth, useSetMonthBalance, useUpdateMonthItem } from '../../lib/hooks/useMonths';
import { useRecurringItems } from '../../lib/hooks/useRecurringItems';
import { useToday } from '../../lib/hooks/useToday';
import type { Account, ItemKind, Month, MonthItem } from '../../lib/types';

const GROUPS: { kind: ItemKind; label: string; dot: string }[] = [
  { kind: 'EXPENSE', label: 'Expenses', dot: 'bg-amber-500' },
  { kind: 'CARD_PAYMENT', label: 'Card payments', dot: 'bg-violet-400' },
  { kind: 'SAVINGS', label: 'Savings', dot: 'bg-emerald-500' },
];
const cardClass = 'rounded-2xl border border-line bg-surface';
const primaryButton = 'flex h-10 items-center gap-2 rounded-[10px] bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90';

/** A blank amount counts as last month's, so the month's sums are a fair estimate before every bill is typed in. */
const estimate = (b: MonthItem) => b.amount ?? b.lastAmount ?? 0;
const sum = (rows: MonthItem[]) => rows.reduce((s, b) => s + estimate(b), 0);

function Heading() {
  return <p className="text-sm font-medium text-muted">Bills</p>;
}

/**
 * Opening a month copies the recurring bills into it once, so the month is not fetched
 * until there are accounts and bills to copy; until then this points at the setup flow.
 */
export default function BillsPage() {
  const today = useToday();
  const accounts = usePaymentAccounts();
  const recurring = useRecurringItems();

  if (!today || accounts.isPending || recurring.isPending) return <Heading />;
  const error = accounts.error ?? recurring.error;
  if (error)
    return (
      <section className="space-y-6">
        <Heading />
        <ErrorBanner error={error} />
      </section>
    );
  if (!accounts.data?.length || !recurring.data?.some((r) => r.active))
    return (
      <section className="space-y-6">
        <Heading />
        <p className="text-sm text-muted">
          Your bills aren&apos;t set up yet.{' '}
          <Link href="/bills/setup" className="font-medium text-accent underline">
            Set up accounts, bills and balances
          </Link>
        </p>
      </section>
    );
  return <Bills today={today} />;
}

function Bills({ today }: { today: string }) {
  const [month] = useMonthParam(today);
  const { data, isPending, error } = useMonth(month);
  const accounts = usePaymentAccounts();
  const add = useAddMonthItem(month);
  const update = useUpdateMonthItem(month);
  const remove = useDeleteMonthItem(month);
  const setBalance = useSetMonthBalance(month);

  const [focus, setFocus] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<MonthItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Something went wrong');
    }
  }

  const edit = (b: MonthItem, change: Partial<MonthItemInput>) => update.mutateAsync({ id: b.id, body: toInput(b, change) });
  const askRemove = (b: MonthItem) => {
    setActionError(null);
    setConfirm(b);
  };

  const items = data?.items ?? [];
  const bills = items.filter((b) => b.kind !== 'INCOME');
  const pay = items.filter((b) => b.kind === 'INCOME');
  const colors = new Map((data?.accounts ?? []).map((a, i) => [a.accountId, accountColor(i)]));
  const inFocus = (b: MonthItem) => !focus || b.accountId === focus;
  const scoped = bills.filter(inFocus);
  const due = scoped.filter((b) => !isPaid(b));
  const overdue = due.filter((b) => isOverdue(b, month, today));
  const blank = bills.filter((b) => b.amount == null);
  const fillable = blank.filter((b) => b.lastAmount != null);
  const total = sum(scoped);
  const paid = sum(scoped.filter(isPaid));
  const focusName = data?.accounts.find((a) => a.accountId === focus)?.accountName;

  /** One at a time: each save answers with the whole month, so the last answer has them all. */
  async function fillFromLastMonth() {
    for (const b of fillable) await edit(b, { amount: b.lastAmount });
  }

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <Heading />
          <h1 className="text-[28px] font-bold tracking-tight">{formatMonth(month)}</h1>
        </div>
        <button onClick={() => setAdding(true)} className={primaryButton}>
          <span aria-hidden="true">+</span> Add one-off bill
        </button>
      </div>

      {(error ?? actionError) && <ErrorBanner error={(error ?? actionError)!} />}

      {isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !data ? null : (
        <>
          <AccountCards
            data={data}
            colors={colors}
            focus={focus}
            onFocus={(id) => setFocus(focus === id ? null : id)}
            onBalance={(accountId, v) => setBalance.mutateAsync({ accountId, startingBalance: v ?? 0 })}
          />

          {!items.length ? (
            <p className="text-sm text-muted">
              No bills in this month. Add pay and bills on an account in{' '}
              <Link href="/accounts" className="font-medium text-accent underline">
                Accounts
              </Link>
              .
            </p>
          ) : (
            <div className={`${cardClass} overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-5 py-4">
                <p role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]">
                  <strong className="font-semibold">
                    {focusName ? `${focusName} · ` : ''}
                    {due.length} {due.length === 1 ? 'bill' : 'bills'} still due · {formatMoney(sum(due))}
                    {due.some((b) => b.amount == null && b.lastAmount != null) ? ' (incl. estimates)' : ''}
                  </strong>
                  {overdue.length > 0 && <span className="text-sm text-red-600 dark:text-red-400">⚠ {overdue.length} overdue</span>}
                </p>
                <AccountChips data={data} colors={colors} focus={focus} onFocus={setFocus} />
              </div>

              <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
                {[
                  { label: 'Total', value: total },
                  { label: 'Expenditure', value: sum(scoped.filter((b) => b.inExpenditure)) },
                  { label: 'Paid', value: paid },
                  { label: 'Still due', value: total - paid },
                ].map((t) => (
                  <div key={t.label} role="group" aria-label={t.label} className="bg-surface px-5 py-3">
                    <dt className="text-xs text-muted">{t.label}</dt>
                    <dd className="text-lg font-semibold">
                      <MoneyText value={t.value} />
                    </dd>
                  </div>
                ))}
              </dl>

              {blank.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 border-b border-line bg-warn/10 px-5 py-2.5 text-sm">
                  <span className="text-warn">
                    {blank.length} {blank.length === 1 ? 'amount' : 'amounts'} to enter
                  </span>
                  {fillable.length > 0 && (
                    <button onClick={() => run(fillFromLastMonth)} className="font-medium text-accent hover:underline">
                      Use last month for the rest
                    </button>
                  )}
                </div>
              )}

              <BillTable
                title="Bills"
                groups={GROUPS.map((g) => ({ ...g, rows: bills.filter((b) => b.kind === g.kind) }))}
                month={month}
                today={today}
                accounts={accounts.data ?? []}
                colors={colors}
                inFocus={inFocus}
                paidLabel="paid"
                onToggle={(b, v) => run(() => edit(b, paidChange(b, v, today)))}
                onAccount={(b, accountId) => run(() => edit(b, { accountId }))}
                onExpenditure={(b, inExpenditure) => run(() => edit(b, { inExpenditure }))}
                onScheduled={(b, scheduledOn) => run(() => edit(b, { scheduledOn }))}
                onDay={(b, billingDay) => run(() => edit(b, { billingDay }))}
                onAmount={(b, amount) => edit(b, amount == null ? { amount, status: 'PENDING', paidOn: null } : { amount })}
                onDelete={askRemove}
              />
            </div>
          )}

          {pay.length > 0 && (
            <div className={`${cardClass} overflow-hidden`}>
              <BillTable
                title="Pay"
                groups={[{ kind: 'INCOME', label: 'Pay', dot: 'bg-sky-500', rows: pay }]}
                month={month}
                today={today}
                accounts={accounts.data ?? []}
                colors={colors}
                inFocus={inFocus}
                paidLabel="received"
                onToggle={(b, v) => run(() => edit(b, paidChange(b, v, today)))}
                onAccount={(b, accountId) => run(() => edit(b, { accountId }))}
                onExpenditure={() => {}}
                onScheduled={() => {}}
                onDay={(b, billingDay) => run(() => edit(b, { billingDay }))}
                onAmount={(b, amount) => edit(b, { amount })}
                onDelete={askRemove}
              />
            </div>
          )}

          <p className="text-[13px] text-muted">
            This month is built from each account&apos;s schedule. Blank amounts use last month&apos;s figure as an estimate. To change a due
            day or add a recurring bill, edit it on its account in{' '}
            <Link href="/accounts" className="text-accent underline">
              Accounts
            </Link>
            .
          </p>
        </>
      )}

      {adding && (
        <BillDialog
          title={`Add a bill to ${formatMonth(month)}`}
          accounts={accounts.data ?? []}
          onClose={() => setAdding(false)}
          onSubmit={(v: BillValues) => add.mutateAsync({ ...v, status: 'PENDING', paidOn: null })}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title="Remove bill"
          message={`Remove “${confirm.name}” from ${formatMonth(month)}? Other months and the recurring bill stay as they are.`}
          confirmLabel="Remove"
          busy={remove.isPending}
          error={actionError}
          onConfirm={async () => {
            setActionError(null);
            try {
              await remove.mutateAsync(confirm.id);
              setConfirm(null);
            } catch (err) {
              setActionError(err instanceof ApiError ? err.message : 'Something went wrong');
            }
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </section>
  );
}

/** One card per payment account: its starting balance is always a box to type in, and the card picks it as the focus. */
function AccountCards({
  data,
  colors,
  focus,
  onFocus,
  onBalance,
}: {
  data: Month;
  colors: Map<string, string>;
  focus: string | null;
  onFocus: (accountId: string) => void;
  onBalance: (accountId: string, v: number | null) => Promise<unknown>;
}) {
  const totals = data.accounts.map((a) => {
    const own = data.items.filter((b) => b.accountId === a.accountId);
    const payIn = sum(own.filter((b) => b.kind === 'INCOME'));
    const out = sum(own.filter((b) => b.kind !== 'INCOME'));
    return { ...a, payIn, out, left: (a.startingBalance ?? 0) + payIn - out };
  });
  return (
    <section aria-label="Accounts" className="space-y-4">
      <div className="flex items-baseline gap-3">
        <span className="text-sm text-muted">Left at month end</span>
        <span className="text-2xl font-semibold tracking-tight">
          <MoneyText value={totals.reduce((s, a) => s + a.left, 0)} />
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {totals.map((a) => {
          const color = colors.get(a.accountId);
          const here = focus === a.accountId;
          const avail = (a.startingBalance ?? 0) + a.payIn;
          return (
            <article
              key={a.accountId}
              aria-label={a.accountName}
              className={`${cardClass} space-y-4 p-5 transition-opacity ${focus && !here ? 'opacity-50' : ''}`}
              style={here ? { borderColor: color } : undefined}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  onClick={() => onFocus(a.accountId)}
                  aria-pressed={here}
                  className="flex flex-col items-start gap-0.5 text-left"
                  title={here ? 'Show every account' : `Highlight ${a.accountName}'s bills`}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: color }} />
                    {a.accountName}
                  </span>
                  <span className="text-xs text-muted">{here ? 'Highlighting its bills · click to clear' : 'Click to highlight its bills'}</span>
                </button>
                <div className="text-right">
                  <p className="text-[22px] font-semibold tracking-tight">
                    <MoneyText value={a.left} />
                  </p>
                  <p className="text-xs text-muted">left at month end</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <label className="flex items-center gap-2">
                  <span className="text-muted">Starting balance</span>
                  <MoneyInput
                    balance
                    value={a.startingBalance}
                    label={`${a.accountName} starting balance`}
                    placeholder="from your bank app"
                    className="w-36"
                    onSave={(v) => onBalance(a.accountId, v)}
                  />
                </label>
                <span className="text-muted">
                  + <MoneyText value={a.payIn} /> pay
                </span>
                <span className="text-muted">
                  − <MoneyText value={a.out} /> bills
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${avail > 0 ? Math.min(100, Math.round((a.out / avail) * 100)) : 100}%`, background: color }} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function AccountChips({
  data,
  colors,
  focus,
  onFocus,
}: {
  data: Month;
  colors: Map<string, string>;
  focus: string | null;
  onFocus: (accountId: string | null) => void;
}) {
  const chip = (here: boolean) =>
    `flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] ${here ? 'border-fg/40 bg-raised text-fg' : 'border-line text-muted hover:text-fg'}`;
  return (
    <div role="group" aria-label="Highlight an account" className="flex flex-wrap gap-2">
      <button aria-pressed={!focus} onClick={() => onFocus(null)} className={chip(!focus)}>
        All accounts
      </button>
      {data.accounts.map((a) => (
        <button key={a.accountId} aria-pressed={focus === a.accountId} onClick={() => onFocus(a.accountId)} className={chip(focus === a.accountId)}>
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: colors.get(a.accountId) }} />
          {a.accountName}
        </button>
      ))}
    </div>
  );
}

/**
 * A date shown as text that opens the date picker when clicked. The date input stays in the page,
 * visually hidden, so the picker opens beside the text and the field still has its label.
 */
function DateText({
  text,
  value,
  label,
  title,
  tone = '',
  min,
  max,
  onChange,
}: {
  text: string;
  value: string;
  label: string;
  title: string;
  tone?: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => picker.current?.showPicker?.()}
        title={title}
        className={`-ml-1 whitespace-nowrap rounded px-1 py-0.5 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-raised ${tone}`}
      >
        {text}
      </button>
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only bottom-0 left-0 dark:[color-scheme:dark]"
      />
    </div>
  );
}

const Glyph = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const iconButton = 'flex size-9 items-center justify-center rounded-lg text-muted hover:bg-raised';

function BillTable({
  title,
  groups,
  month,
  today,
  accounts,
  colors,
  inFocus,
  paidLabel,
  onToggle,
  onAccount,
  onExpenditure,
  onScheduled,
  onDay,
  onAmount,
  onDelete,
}: {
  title: string;
  groups: { kind: ItemKind; label: string; dot: string; rows: MonthItem[] }[];
  month: string;
  today: string;
  accounts: Account[];
  colors: Map<string, string>;
  inFocus: (b: MonthItem) => boolean;
  paidLabel: string;
  onToggle: (b: MonthItem, paid: boolean) => void;
  onAccount: (b: MonthItem, accountId: string) => void;
  onExpenditure: (b: MonthItem, inExpenditure: boolean) => void;
  onScheduled: (b: MonthItem, scheduledOn: string | null) => void;
  onDay: (b: MonthItem, billingDay: number | null) => void;
  onAmount: (b: MonthItem, amount: number | null) => Promise<unknown>;
  onDelete: (b: MonthItem) => void;
}) {
  // Pay is never scheduled and never counts toward Expenditure, so the pay table has neither column.
  const hasBills = groups.some((g) => g.kind !== 'INCOME');
  const cols = hasBills ? 8 : 6;
  return (
    <div className="overflow-x-auto">
      <table aria-label={title} className="w-full min-w-[760px] text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-2.5 pl-5 font-medium capitalize">{paidLabel}</th>
            <th className="py-2.5 font-medium">{hasBills ? 'Bill' : 'Paycheck'}</th>
            <th className="py-2.5 font-medium">Due</th>
            {hasBills && (
              <th className="py-2.5 font-medium" title="The day the payment is set up to go out. No reminder before then; on that day it's marked paid.">
                Scheduled
              </th>
            )}
            <th className="py-2.5 font-medium">{hasBills ? 'Pay from' : 'Into'}</th>
            <th className="py-2.5 text-right font-medium">Amount</th>
            {hasBills && <th className="py-2.5 pl-4 text-center font-medium">Counts</th>}
            <th className="py-2.5 pr-5" />
          </tr>
        </thead>
        {groups.map(({ kind, label, dot, rows }) => {
          if (!rows.length) return null;
          return (
            <tbody key={kind}>
              <tr className="border-t border-line bg-bg/60">
                <th colSpan={cols} scope="rowgroup" className="px-5 py-2 text-left text-[13px] font-semibold">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
                    {label}
                    <span className="font-normal text-muted">
                      {rows.length} · <MoneyText value={sum(rows)} />
                    </span>
                  </span>
                </th>
              </tr>
              {rows.map((b) => {
                const overdue = isOverdue(b, month, today);
                const paid = isPaid(b);
                return (
                  <tr key={b.id} className={`border-t border-line transition-opacity ${inFocus(b) ? '' : 'opacity-30'} ${overdue ? 'bg-red-500/5' : ''}`}>
                    <td className="py-2 pl-5">
                      <input
                        type="checkbox"
                        checked={paid}
                        disabled={b.amount == null}
                        title={b.amount == null ? 'Add an amount first' : undefined}
                        aria-label={`${b.name} ${paidLabel}`}
                        onChange={(e) => onToggle(b, e.target.checked)}
                        className="size-[18px] cursor-pointer accent-[var(--good)] disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className={`py-2 pr-3 font-medium ${paid ? 'text-muted line-through' : ''}`}>{b.name}</td>
                    <td className="py-2 pr-3">
                      <DateText
                        text={dueText(b, month, today)}
                        value={b.billingDay ? dueDate(month, b.billingDay) : ''}
                        label={`${b.name} due date`}
                        title="Change the due date for this month"
                        tone={overdue ? 'font-medium text-red-600 dark:text-red-400' : b.billingDay == null ? 'text-muted' : ''}
                        min={`${month}-01`}
                        max={dueDate(month, 31)}
                        onChange={(v) => onDay(b, v ? Number(v.slice(8)) : null)}
                      />
                    </td>
                    {hasBills && (
                      <td className="py-2 pr-3">
                        <DateText
                          text={b.scheduledOn ? formatShortDate(b.scheduledOn) : '—'}
                          value={b.scheduledOn ?? ''}
                          label={`${b.name} scheduled date`}
                          title="Set when the payment goes out"
                          tone={b.scheduledOn ? '' : 'text-muted'}
                          onChange={(v) => onScheduled(b, v || null)}
                        />
                      </td>
                    )}
                    <td className="py-2 pr-3">
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true" className="size-2 shrink-0 rounded-[2px]" style={{ background: colors.get(b.accountId) }} />
                        <select
                          aria-label={`${b.name} paid from`}
                          value={b.accountId}
                          onChange={(e) => onAccount(b, e.target.value)}
                          className="h-9 rounded-lg border border-line bg-bg px-2"
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                          {!accounts.some((a) => a.id === b.accountId) && <option value={b.accountId}>{b.accountName}</option>}
                        </select>
                      </span>
                    </td>
                    <td className="py-2">
                      <span className="flex items-center justify-end gap-1">
                        {b.amount == null && b.lastAmount != null && (
                          <button
                            onClick={() => onAmount(b, b.lastAmount)}
                            aria-label={`Use last month's amount for ${b.name}`}
                            title={`Use last month's ${formatMoney(b.lastAmount)}`}
                            className={`${iconButton} hover:text-fg`}
                          >
                            <Glyph d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" size={15} />
                          </button>
                        )}
                        <MoneyInput
                          value={b.amount}
                          label={`${b.name} amount`}
                          placeholder={b.lastAmount != null ? b.lastAmount.toFixed(2) : ''}
                          className="w-32"
                          onSave={(v) => onAmount(b, v)}
                        />
                      </span>
                    </td>
                    {hasBills && (
                      <td className="py-2 pl-4 text-center">
                        <input
                          type="checkbox"
                          checked={b.inExpenditure}
                          aria-label={`${b.name} in expenditure`}
                          title="Counts toward Expenditure"
                          onChange={(e) => onExpenditure(b, e.target.checked)}
                          className="size-4 cursor-pointer accent-[var(--accent)]"
                        />
                      </td>
                    )}
                    <td className="py-2 pr-5">
                      <button onClick={() => onDelete(b)} aria-label={`Remove ${b.name}`} title="Remove from this month" className={`${iconButton} ml-auto hover:text-red-600`}>
                        <Glyph d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
