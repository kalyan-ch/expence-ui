'use client';

import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { PageHeader } from '../../../components/PageHeader';
import type { SubscriptionInput } from '../../../lib/api/subscriptions';
import { formatMoney, formatShortDate, isoDate } from '../../../lib/format';
import {
  useCreateSubscription,
  useDeleteSubscription,
  useDismissSuggestion,
  useSubscriptions,
  useSuggestions,
  useUpdateSubscription,
} from '../../../lib/hooks/useSubscriptions';
import { useToday } from '../../../lib/hooks/useToday';
import { titleCase } from '../../../lib/merchant';
import type { Subscription, SubscriptionSuggestion } from '../../../lib/types';
import { CYCLE_LABEL, SubscriptionDialog } from './SubscriptionDialog';

/** Renewals within this many days are listed at the top. */
const SOON_DAYS = 30;
const PER: Record<Subscription['cycle'], string> = { WEEKLY: 'week', MONTHLY: 'month', QUARTERLY: '3 months', YEARLY: 'year' };
const cardClass = 'space-y-3 rounded-lg border border-black/10 p-4 text-sm dark:border-white/15';
const smallButton = 'rounded border border-black/20 px-2 py-1 text-xs hover:bg-black/5 dark:border-white/25 dark:hover:bg-white/10';

/** Every subscription in one place: what they cost, what renews soon, and repeating charges not tracked yet. */
export default function SubscriptionsPage() {
  const today = useToday();
  const subs = useSubscriptions();
  const suggestions = useSuggestions();
  const create = useCreateSubscription();
  const update = useUpdateSubscription();
  const remove = useDeleteSubscription();
  const [dialog, setDialog] = useState<{ sub?: Subscription; start?: Partial<SubscriptionInput> } | null>(null);
  const [confirm, setConfirm] = useState<Subscription | null>(null);

  const all = subs.data ?? [];
  const active = all.filter((s) => s.active);
  const cancelled = all.filter((s) => !s.active);
  const monthly = active.reduce((sum, s) => sum + s.monthlyCost, 0);
  const soonBy = today ? isoDate(new Date(new Date(`${today}T00:00`).getTime() + SOON_DAYS * 86_400_000)) : '';
  const soon = active.filter((s) => s.nextRenewal && s.nextRenewal <= soonBy).sort((a, b) => a.nextRenewal!.localeCompare(b.nextRenewal!));

  const input = (s: Subscription, change: Partial<SubscriptionInput> = {}): SubscriptionInput => ({
    name: s.name,
    amount: s.amount,
    cycle: s.cycle,
    nextRenewal: s.nextRenewal,
    accountId: s.accountId,
    categoryId: s.categoryId,
    matchPattern: s.matchPattern,
    active: s.active,
    notes: s.notes,
    ...change,
  });

  return (
    <section className="space-y-6">
      <PageHeader
        title="Subscriptions"
        action={
          <button onClick={() => setDialog({})} className="rounded bg-black px-3 py-2 text-sm text-white dark:bg-white dark:text-black">
            Add subscription
          </button>
        }
      />
      {(subs.error ?? update.error) && <ErrorBanner error={(subs.error ?? update.error)!} />}

      {active.length > 0 && (
        <dl className="grid grid-cols-3 gap-4">
          <Fact label="Active">{active.length}</Fact>
          <Fact label="Per month">{formatMoney(monthly)}</Fact>
          <Fact label="Per year">{formatMoney(monthly * 12)}</Fact>
        </dl>
      )}

      {soon.length > 0 && (
        <div className={cardClass}>
          <h2 className="font-semibold">Renewing in the next {SOON_DAYS} days</h2>
          <ul className="space-y-1">
            {soon.map((s) => (
              <li key={s.id} className="flex justify-between gap-4">
                <span>
                  {formatShortDate(s.nextRenewal!)} · {s.name}
                  {s.accountName && <span className="opacity-60"> on {s.accountName}</span>}
                </span>
                <span className="tabular-nums">{formatMoney(s.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Suggestions items={suggestions.data ?? []} onTrack={(s) => setDialog({ start: fromSuggestion(s) })} />

      {subs.isPending ? (
        <p className="text-sm opacity-70">Loading…</p>
      ) : !active.length ? (
        <EmptyState message="No subscriptions tracked yet. Add one, or track a suggestion once statements are imported." />
      ) : (
        <SubscriptionTable rows={active} onEdit={(s) => setDialog({ sub: s })} onCancel={(s) => update.mutate({ id: s.id, body: input(s, { active: false }) })} />
      )}

      {cancelled.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Cancelled ({cancelled.length})</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {cancelled.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 border-b border-black/5 py-1.5 dark:border-white/10">
                <span>
                  {s.name} <span className="opacity-60">· {formatMoney(s.amount)} / {PER[s.cycle]} · cancelled {s.cancelledOn && formatShortDate(s.cancelledOn)}</span>
                  {s.lastChargedOn && s.cancelledOn && s.lastChargedOn > s.cancelledOn && (
                    <span className="block text-xs text-red-700 dark:text-red-400">Still charged on {formatShortDate(s.lastChargedOn)}</span>
                  )}
                </span>
                <span className="flex gap-2">
                  <button onClick={() => update.mutate({ id: s.id, body: input(s, { active: true }) })} className={smallButton}>
                    Resubscribe
                  </button>
                  <button onClick={() => setConfirm(s)} aria-label={`Delete ${s.name}`} className="px-2 text-xs text-red-700 hover:underline">
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {dialog && (
        <SubscriptionDialog
          title={dialog.sub ? `Edit ${dialog.sub.name}` : 'Add subscription'}
          start={dialog.sub ? input(dialog.sub) : dialog.start}
          onClose={() => setDialog(null)}
          onSubmit={(body) => (dialog.sub ? update.mutateAsync({ id: dialog.sub.id, body }) : create.mutateAsync(body))}
        />
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete subscription"
          message={`Delete “${confirm.name}”? Its charges stay in your transactions.`}
          confirmLabel="Delete"
          busy={remove.isPending}
          error={remove.error?.message ?? null}
          onConfirm={async () => {
            await remove.mutateAsync(confirm.id);
            setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </section>
  );
}

function fromSuggestion(s: SubscriptionSuggestion): Partial<SubscriptionInput> {
  return { name: titleCase(s.key), amount: s.amount, cycle: s.cycle, accountId: s.accountId, matchPattern: s.key };
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="rounded-lg border border-black/10 p-3 dark:border-white/15">
      <dt className="text-sm opacity-70">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function Suggestions({ items, onTrack }: { items: SubscriptionSuggestion[]; onTrack: (s: SubscriptionSuggestion) => void }) {
  const dismiss = useDismissSuggestion();
  if (!items.length) return null;
  return (
    <div className={cardClass}>
      <h2 className="font-semibold">Looks like a subscription</h2>
      <p className="opacity-70">These merchants charge about the same amount on a regular cycle.</p>
      {dismiss.error && <ErrorBanner error={dismiss.error} />}
      <ul aria-label="Suggested subscriptions" className="divide-y divide-black/5 dark:divide-white/10">
        {items.map((s) => (
          <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              {s.example}
              <span className="block text-xs opacity-60">
                {formatMoney(s.amount)} {CYCLE_LABEL[s.cycle].toLowerCase()} · {s.charges} charges, latest {formatShortDate(s.lastChargedOn)} · {s.accountName}
              </span>
            </span>
            <span className="flex gap-2">
              <button onClick={() => onTrack(s)} className={smallButton}>
                Track
              </button>
              <button onClick={() => dismiss.mutate(s.key)} className={smallButton}>
                Not a subscription
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SubscriptionTable({ rows, onEdit, onCancel }: { rows: Subscription[]; onEdit: (s: Subscription) => void; onCancel: (s: Subscription) => void }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="Subscriptions" className="w-full text-sm">
        <thead className="border-b border-black/10 text-left text-xs uppercase tracking-wide opacity-60 dark:border-white/15">
          <tr>
            <th className="py-2">Name</th>
            <th className="py-2 text-right">Price</th>
            <th className="py-2 text-right">Per month</th>
            <th className="py-2 pl-4">Charged to</th>
            <th className="py-2">Next renewal</th>
            <th className="py-2">Last charge</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const changed = s.lastChargedAmount != null && Math.abs(s.lastChargedAmount - s.amount) >= 0.01;
            return (
              <tr key={s.id} className="border-b border-black/5 dark:border-white/10">
                <td className="py-2">
                  {s.name}
                  {(s.categoryName || s.notes) && <span className="block text-xs opacity-60">{[s.categoryName, s.notes].filter(Boolean).join(' · ')}</span>}
                </td>
                <td className="py-2 text-right tabular-nums whitespace-nowrap">
                  {formatMoney(s.amount)} / {PER[s.cycle]}
                </td>
                <td className="py-2 text-right tabular-nums">{formatMoney(s.monthlyCost)}</td>
                <td className="py-2 pl-4">{s.accountName ?? <span className="opacity-50">—</span>}</td>
                <td className="py-2 whitespace-nowrap">{s.nextRenewal ? formatShortDate(s.nextRenewal) : <span className="opacity-50">—</span>}</td>
                <td className="py-2 whitespace-nowrap">
                  {s.lastChargedOn ? (
                    <>
                      {formatShortDate(s.lastChargedOn)} · {formatMoney(s.lastChargedAmount!)}
                      {changed && (
                        <span className="block text-xs font-medium text-amber-700 dark:text-amber-300">
                          Price {s.lastChargedAmount! > s.amount ? 'up' : 'down'} from {formatMoney(s.amount)}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="opacity-50" title="No imported charge matches its statement name yet">
                      none found
                    </span>
                  )}
                </td>
                <td className="py-2 text-right whitespace-nowrap">
                  <button onClick={() => onEdit(s)} aria-label={`Edit ${s.name}`} className="px-2 hover:underline">
                    Edit
                  </button>
                  <button onClick={() => onCancel(s)} aria-label={`Cancel ${s.name}`} className="px-2 text-red-700 hover:underline">
                    Cancelled it
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
