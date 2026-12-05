'use client';

import { useState } from 'react';
import { ApiError } from '../lib/api/client';
import { recurringInput } from '../lib/bills';
import { formatSchedule, KIND_LABEL } from '../lib/format';
import { useAccounts, usePaymentAccounts } from '../lib/hooks/useAccounts';
import { useCreateRecurringItem, useDeleteRecurringItem, useRecurringItems, useUpdateRecurringItem } from '../lib/hooks/useRecurringItems';
import type { Account, RecurringItem } from '../lib/types';
import { BillDialog, type BillValues } from './BillDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorBanner } from './ErrorBanner';
import { MoneyText } from './MoneyText';
import { secondaryButton } from './PageHeader';

/**
 * What an account brings in and pays out every month: the recurring items Bills copies into each new month.
 * A checking account lists its pay and the bills paid from it; a card lists the bill that pays it off.
 */
export function AccountSchedule({ account }: { account: Account }) {
  const { data: items = [], error } = useRecurringItems();
  const payAccounts = usePaymentAccounts();
  const all = useAccounts();
  const create = useCreateRecurringItem();
  const update = useUpdateRecurringItem();
  const remove = useDeleteRecurringItem();
  const [dialog, setDialog] = useState<{ item?: RecurringItem; preset: BillValues } | null>(null);
  const [confirm, setConfirm] = useState<RecurringItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const card = account.type === 'CREDIT_CARD';
  const pay = items.filter((r) => r.kind === 'INCOME' && r.accountId === account.id);
  const bills = items.filter((r) => r.kind !== 'INCOME' && r.accountId === account.id);
  const payments = items.filter((r) => r.cardAccountId === account.id);
  const preset: BillValues = card
    ? { name: account.name, kind: 'CARD_PAYMENT', accountId: payAccounts.data?.[0]?.id ?? '', amount: null, billingDay: null, cardAccountId: account.id }
    : { name: '', kind: 'EXPENSE', accountId: account.id, amount: null, billingDay: null };

  async function run(action: Promise<unknown>) {
    setActionError(null);
    try {
      await action;
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Something went wrong');
    }
  }

  function submit(v: BillValues) {
    const { amount, ...rest } = v;
    const body = { ...rest, defaultAmount: amount };
    return dialog?.item
      ? update.mutateAsync({ id: dialog.item.id, body: recurringInput(dialog.item, body) })
      : create.mutateAsync({ ...body, sortOrder: items.length, active: true });
  }

  const table = (title: string, rows: RecurringItem[], empty: string) => (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length ? (
        <ScheduleTable
          title={title}
          rows={rows}
          showFrom={card}
          onEdit={(item) => setDialog({ item, preset: { ...item, amount: item.defaultAmount } })}
          onToggle={(r, change) => run(update.mutateAsync({ id: r.id, body: recurringInput(r, change) }))}
          onDelete={(r) => {
            setActionError(null);
            setConfirm(r);
          }}
        />
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </div>
  );

  // Savings and cash accounts that pay no bills have nothing to schedule.
  if (!card && !account.paymentAccount) return null;

  return (
    <section aria-labelledby="schedule-h" className="space-y-5 rounded-2xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 id="schedule-h" className="text-base font-semibold">
            {card ? 'Payment schedule' : 'Schedule'}
          </h2>
          <p className="text-[13px] text-muted">
            {card
              ? 'Creates a card payment bill on Bills each month. Changes apply to months not yet opened.'
              : 'What lands in and leaves this account every month. Changes apply to months not yet opened.'}
          </p>
        </div>
        {(!card || !payments.length) && (
          <button onClick={() => setDialog({ preset })} className={secondaryButton}>
            <span aria-hidden="true">+</span> {card ? 'Set up payment' : 'Add bill or pay'}
          </button>
        )}
      </div>

      {(error ?? (!confirm && actionError)) && <ErrorBanner error={(error ?? actionError)!} />}

      {card ? (
        table('Payments', payments, 'No bill pays this card yet. Set one up and it lands on Bills every month.')
      ) : (
        <>
          {table('Pay in', pay, 'No pay lands here.')}
          {table('Bills paid from here', bills, 'No bills are paid from here yet.')}
        </>
      )}

      {dialog && (
        <BillDialog
          title={dialog.item ? `Edit ${dialog.item.name}` : card ? `Pay off ${account.name}` : `Add to ${account.name}`}
          bill={dialog.preset}
          accounts={payAccounts.data ?? []}
          amountField="defaultAmount"
          schedule
          cards={(all.data ?? []).filter((a) => a.type === 'CREDIT_CARD')}
          onClose={() => setDialog(null)}
          onSubmit={submit}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title="Delete recurring bill"
          message={`Delete “${confirm.name}”? A bill already used by a month can only be retired: untick Active instead.`}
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

function ScheduleTable({
  title,
  rows,
  showFrom,
  onEdit,
  onToggle,
  onDelete,
}: {
  title: string;
  rows: RecurringItem[];
  showFrom: boolean;
  onEdit: (r: RecurringItem) => void;
  onToggle: (r: RecurringItem, change: { active?: boolean; inExpenditure?: boolean }) => void;
  onDelete: (r: RecurringItem) => void;
}) {
  const income = rows.every((r) => r.kind === 'INCOME');
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table aria-label={title} className="w-full min-w-[620px] text-sm">
        <thead className="bg-bg/60 text-left text-xs text-muted">
          <tr>
            <th className="px-4 py-2 font-medium">Name</th>
            {!income && <th className="py-2 font-medium">Kind</th>}
            <th className="py-2 font-medium">When</th>
            {showFrom && <th className="py-2 font-medium">Paid from</th>}
            <th className="py-2 text-right font-medium">Usual amount</th>
            {!income && <th className="py-2 pl-4 text-center font-medium">Counts</th>}
            <th className="py-2 pl-4 text-center font-medium">Active</th>
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`border-t border-line ${r.active ? '' : 'text-muted'}`}>
              <td className="px-4 py-2.5 font-medium">{r.name}</td>
              {!income && <td className="py-2.5 text-muted">{KIND_LABEL[r.kind]}</td>}
              <td className="py-2.5">
                <button onClick={() => onEdit(r)} aria-label={`Edit ${r.name} schedule`} className="underline decoration-dotted underline-offset-4 hover:text-accent">
                  {formatSchedule(r)}
                </button>
              </td>
              {showFrom && <td className="py-2.5">{r.accountName}</td>}
              <td className="py-2.5 text-right">{r.defaultAmount == null ? <span className="text-muted">Varies</span> : <MoneyText value={r.defaultAmount} />}</td>
              {!income && (
                <td className="py-2.5 pl-4 text-center">
                  {r.kind !== 'INCOME' && (
                    <input
                      type="checkbox"
                      checked={r.inExpenditure}
                      aria-label={`${r.name} in expenditure`}
                      onChange={(e) => onToggle(r, { inExpenditure: e.target.checked })}
                      className="size-4 accent-[var(--accent)]"
                    />
                  )}
                </td>
              )}
              <td className="py-2.5 pl-4 text-center">
                <input
                  type="checkbox"
                  checked={r.active}
                  aria-label={`${r.name} active`}
                  onChange={(e) => onToggle(r, { active: e.target.checked })}
                  className="size-4 accent-[var(--good)]"
                />
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right">
                <button onClick={() => onEdit(r)} aria-label={`Edit ${r.name}`} className="px-2 text-accent hover:underline">
                  Edit
                </button>
                <button onClick={() => onDelete(r)} aria-label={`Delete ${r.name}`} className="px-2 text-red-600 hover:underline dark:text-red-400">
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
