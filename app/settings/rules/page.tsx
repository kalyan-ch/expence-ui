'use client';

import { EmptyState } from '../../../components/EmptyState';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { PageHeader } from '../../../components/PageHeader';
import { useDeleteRule, useRules } from '../../../lib/hooks/useCategoryRules';

/** Saved rules; removing one keeps whatever it already filed. */
export default function RulesPage() {
  const { data: rules = [] } = useRules();
  const remove = useDeleteRule();
  return (
    <section>
      <PageHeader title="Rules" />
      <p className="mb-4 max-w-2xl text-sm opacity-70">
        A rule files every transaction whose merchant contains its words. Rules are made when you file a merchant on
        Spending → Categorize, and a starter set covers common merchants. Removing one keeps what it already filed.
      </p>
      {remove.error && <ErrorBanner error={remove.error} />}
      {!rules.length ? (
        <EmptyState message="No rules yet." />
      ) : (
      <table aria-label="Rules" className="w-full text-sm">
        <tbody>
          {rules.map((r) => (
            <tr key={r.id} className="border-b border-black/5 dark:border-white/10">
              <td className="py-1.5">&quot;{r.pattern}&quot;</td>
              <td className="py-1.5">→ {r.categoryName}</td>
              <td className="py-1.5 text-xs opacity-60">{r.categoryKind === 'INCOME' ? 'money in' : 'money out'}</td>
              <td className="py-1.5 text-right">
                <button onClick={() => remove.mutate(r.id)} aria-label={`Remove rule ${r.pattern}`} className="px-2 text-red-700 hover:underline">
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      )}
    </section>
  );
}
