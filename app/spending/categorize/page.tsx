'use client';

import { useState } from 'react';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { PageHeader } from '../../../components/PageHeader';
import { formatMoney } from '../../../lib/format';
import { useCategories } from '../../../lib/hooks/useCategories';
import { useApplyRules, useMerchants, useSaveRule } from '../../../lib/hooks/useCategoryRules';
import type { Category, Merchant } from '../../../lib/types';

const inputClass = 'rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/20';
const primaryClass = 'rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-40 dark:bg-white dark:text-black';

/** Uncategorised purchases by merchant: one choice files every purchase from it, now and in future imports. */
export default function CategorizePage() {
  const merchants = useMerchants();
  const { data: categories = [] } = useCategories();
  const save = useSaveRule();
  const applyAll = useApplyRules();
  const [done, setDone] = useState<string | null>(null);

  async function runRules() {
    const { applied } = await applyAll.mutateAsync();
    setDone(applied ? `Filed ${applied} ${applied === 1 ? 'transaction' : 'transactions'} by your rules.` : 'No rule matched anything left to categorize.');
  }

  async function file(pattern: string, categoryId: string) {
    const { applied, rule } = await save.mutateAsync({ pattern, categoryId });
    setDone(`Filed ${applied} ${applied === 1 ? 'transaction' : 'transactions'} under ${rule.categoryName}. Future imports from "${rule.pattern}" will be too.`);
  }

  return (
    <section className="space-y-6">
      <PageHeader
        title="Categorize"
        action={
          merchants.data?.length ? (
            <button onClick={runRules} disabled={applyAll.isPending} className={primaryClass}>
              Run rules on these
            </button>
          ) : undefined
        }
      />
      <p className="max-w-2xl text-sm opacity-70">
        Pick a category for a merchant and every purchase from it is filed, along with any you import later. Each choice is
        saved as a rule (see Settings → Rules). Shorten the name to
        match more, e.g. &quot;amzn&quot; for every Amazon order. Card payments go under <strong>Card payment</strong>, which
        isn&apos;t counted as spending: the purchases on the card already are.
      </p>
      {done && (
        <p role="status" className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
          {done}
        </p>
      )}
      {(merchants.error ?? save.error ?? applyAll.error) && <ErrorBanner error={(merchants.error ?? save.error ?? applyAll.error)!} />}

      {merchants.isPending ? (
        <p className="text-sm opacity-70">Loading…</p>
      ) : !merchants.data?.length ? (
        <EmptyState message="Everything is categorized." />
      ) : (
        <ul aria-label="Merchants to categorize" className="divide-y divide-black/5 rounded-lg border border-black/10 text-sm dark:divide-white/10 dark:border-white/15">
          {merchants.data.map((m) => (
            <MerchantRow
              key={`${m.key}|${m.type}`}
              merchant={m}
              // A refund goes back under what was bought; other money in is income.
              categories={categories.filter((c) => c.kind === (m.type === 'INCOME' && !m.refund ? 'INCOME' : 'EXPENSE'))}
              busy={save.isPending}
              onFile={file}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function MerchantRow({
  merchant: m,
  categories,
  busy,
  onFile,
}: {
  merchant: Merchant;
  categories: Category[];
  busy: boolean;
  onFile: (pattern: string, categoryId: string) => void;
}) {
  const [pattern, setPattern] = useState(m.key);
  const [categoryId, setCategoryId] = useState('');
  return (
    <li className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <p className="truncate font-medium" title={m.example}>
          {m.example}
        </p>
        <p className="text-xs opacity-60">
          {m.count} {m.count === 1 ? 'transaction' : 'transactions'} · {formatMoney(m.total)}{' '}
          {m.refund ? 'refunded: pick what was bought' : m.type === 'INCOME' ? 'in' : 'spent'}
        </p>
      </div>
      <input aria-label={`${m.example} match`} value={pattern} onChange={(e) => setPattern(e.target.value)} className={inputClass} />
      <select aria-label={`${m.example} category`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
        <option value="">Pick a category</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.excluded ? ' (not spending)' : ''}
          </option>
        ))}
      </select>
      <button onClick={() => onFile(pattern, categoryId)} disabled={!categoryId || !pattern.trim() || busy} className={primaryClass}>
        File
      </button>
    </li>
  );
}
