'use client';

import { useState } from 'react';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { FormField } from '../../../components/FormField';
import { Modal } from '../../../components/Modal';
import { ApiError } from '../../../lib/api/client';
import type { SubscriptionInput } from '../../../lib/api/subscriptions';
import { useAccounts } from '../../../lib/hooks/useAccounts';
import { useCategories } from '../../../lib/hooks/useCategories';
import { formatMoney, formatShortDate, isoDate } from '../../../lib/format';
import { useToday } from '../../../lib/hooks/useToday';
import { useTransactions } from '../../../lib/hooks/useTransactions';
import { merchantKey, titleCase } from '../../../lib/merchant';
import type { SubscriptionCycle, Transaction } from '../../../lib/types';

/** Purchases are searched over about a year, so a yearly renewal can be found too. */
const SEARCH_DAYS = 400;
const RESULTS = 8;

/**
 * Search past purchases and pick one: it fills in the price, card, statement name and category, so the
 * subscription matches its charges from the start.
 */
function TransactionPicker({ onPick }: { onPick: (t: Transaction) => void }) {
  const today = useToday();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Transaction | null>(null);
  const from = today ? isoDate(new Date(new Date(`${today}T00:00`).getTime() - SEARCH_DAYS * 86_400_000)) : undefined;
  const list = useTransactions({ type: 'EXPENSE', from, q: q.trim() || undefined, size: RESULTS });
  const rows = list.data?.content ?? [];

  return (
    <div className="space-y-2 rounded-lg border border-black/10 p-3 text-sm dark:border-white/15">
      <label htmlFor="sub-pick" className="block font-medium">
        Pick from a transaction <span className="font-normal opacity-60">(optional)</span>
      </label>
      <input
        id="sub-pick"
        value={q}
        placeholder="Search purchases, e.g. netflix"
        onChange={(e) => setQ(e.target.value)}
        className="w-full rounded border border-black/20 px-3 py-2 dark:border-white/20"
      />
      {picked && (
        <p className="text-xs opacity-70" role="status">
          Filled in from {picked.description} on {formatShortDate(picked.occurredOn)}.
        </p>
      )}
      {rows.length === 0 ? (
        <p className="text-xs opacity-60">{list.isPending ? 'Searching…' : 'No purchases match.'}</p>
      ) : (
        <ul aria-label="Matching purchases" className="max-h-48 divide-y divide-black/5 overflow-y-auto dark:divide-white/10">
          {rows.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  setPicked(t);
                  onPick(t);
                }}
                className={`flex w-full items-center gap-3 px-1 py-1.5 text-left hover:bg-black/5 dark:hover:bg-white/10 ${picked?.id === t.id ? 'bg-black/5 dark:bg-white/10' : ''}`}
              >
                <span className="w-14 shrink-0 text-xs opacity-60">{formatShortDate(t.occurredOn)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {t.description}
                  <span className="block text-xs opacity-60">{t.accountName}</span>
                </span>
                <span className="tabular-nums">{formatMoney(Math.abs(t.amount))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const CYCLE_LABEL: Record<SubscriptionCycle, string> = { WEEKLY: 'Weekly', MONTHLY: 'Monthly', QUARTERLY: 'Every 3 months', YEARLY: 'Yearly' };
const CYCLES = Object.keys(CYCLE_LABEL) as SubscriptionCycle[];

/** Add or edit a subscription; `start` prefills it, e.g. from a suggestion. */
export function SubscriptionDialog({
  title,
  start,
  onSubmit,
  onClose,
}: {
  title: string;
  start?: Partial<SubscriptionInput>;
  onSubmit: (body: SubscriptionInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories('EXPENSE');
  const [name, setName] = useState(start?.name ?? '');
  const [amount, setAmount] = useState(start?.amount == null ? '' : String(start.amount));
  const [cycle, setCycle] = useState<SubscriptionCycle>(start?.cycle ?? 'MONTHLY');
  const [nextRenewal, setNextRenewal] = useState(start?.nextRenewal ?? '');
  const [accountId, setAccountId] = useState(start?.accountId ?? '');
  const [categoryId, setCategoryId] = useState(start?.categoryId ?? '');
  const [matchPattern, setMatchPattern] = useState(start?.matchPattern ?? '');
  const [notes, setNotes] = useState(start?.notes ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name,
        amount: Number(amount),
        cycle,
        nextRenewal: nextRenewal || null,
        accountId: accountId || null,
        categoryId: categoryId || null,
        matchPattern: matchPattern || null,
        active: start?.active ?? true,
        notes: notes || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'Something went wrong'));
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (f: string) => error?.fieldErrors?.[f];
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {error && !error.fieldErrors && <ErrorBanner error={error} />}
        <TransactionPicker
          onPick={(t) => {
            const key = merchantKey(t.description ?? '');
            if (!name.trim()) setName(titleCase(key));
            setAmount(String(Math.abs(t.amount)));
            setAccountId(t.accountId);
            setMatchPattern(key);
            if (t.categoryId && t.type === 'EXPENSE') setCategoryId(t.categoryId);
          }}
        />
        <FormField id="sub-name" label="Name" error={fieldError('name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField id="sub-amount" label="Price" error={fieldError('amount')}>
            <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField id="sub-cycle" label="Billed" error={fieldError('cycle')}>
            <select value={cycle} onChange={(e) => setCycle(e.target.value as SubscriptionCycle)}>
              {CYCLES.map((c) => (
                <option key={c} value={c}>
                  {CYCLE_LABEL[c]}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField id="sub-renewal" label="Next renewal (optional; worked out from charges if blank)" error={fieldError('nextRenewal')}>
          <input type="date" value={nextRenewal} onChange={(e) => setNextRenewal(e.target.value)} />
        </FormField>
        <FormField id="sub-account" label="Charged to" error={fieldError('accountId')}>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Not set</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="sub-category" label="Category" error={fieldError('categoryId')}>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Not set</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="sub-match" label="Statement name (to find its charges; blank uses the name)" error={fieldError('matchPattern')}>
          <input value={matchPattern} placeholder="e.g. netflix" onChange={(e) => setMatchPattern(e.target.value)} />
        </FormField>
        <FormField id="sub-notes" label="Notes" error={fieldError('notes')}>
          <input value={notes} placeholder="e.g. shared with family, cancel before trial ends" onChange={(e) => setNotes(e.target.value)} />
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded px-3 py-2 text-sm hover:bg-black/5">
            Cancel
          </button>
          <button type="submit" disabled={saving || !name.trim() || !(Number(amount) > 0)} className="rounded bg-black px-3 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
