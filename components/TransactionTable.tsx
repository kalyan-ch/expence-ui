'use client';

import { formatShortDate } from '../lib/format';
import { useAccounts } from '../lib/hooks/useAccounts';
import { useCategories } from '../lib/hooks/useCategories';
import { useSetCategory } from '../lib/hooks/useCategoryRules';
import type { Category, Transaction } from '../lib/types';
import { ErrorBanner } from './ErrorBanner';
import { MoneyText } from './MoneyText';

const selectClass = 'max-w-44 rounded border border-black/20 bg-transparent px-1 py-0.5 dark:border-white/20';

/**
 * Transactions with a category picker on each. What a row can be filed under follows its direction: money out
 * takes an expense category, money in an income one, and money in on a credit card (a refund) an expense one
 * too, so it nets against what was bought. Transfer legs have no category.
 */
export function TransactionTable({ label, rows, showAccount = true }: { label: string; rows: Transaction[]; showAccount?: boolean }) {
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const cards = new Set(accounts.filter((a) => a.type === 'CREDIT_CARD').map((a) => a.id));
  const setCategory = useSetCategory();
  const expense = categories.filter((c) => c.kind === 'EXPENSE');
  const income = categories.filter((c) => c.kind === 'INCOME');

  return (
    <div className="space-y-2">
      {setCategory.error && <ErrorBanner error={setCategory.error} />}
      <table aria-label={label} className="w-full text-sm">
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="border-b border-black/5 dark:border-white/10">
              <td className="py-1.5 pr-3 whitespace-nowrap opacity-70">{formatShortDate(t.occurredOn)}</td>
              <td className="py-1.5 pr-3">{t.description}</td>
              {showAccount && <td className="py-1.5 pr-3 text-xs opacity-60">{t.accountName}</td>}
              <td className="py-1.5 pr-3">
                {t.type === 'TRANSFER' ? (
                  <span className="text-xs opacity-60">Transfer</span>
                ) : (
                  <select
                    aria-label={`${t.description} category`}
                    value={t.categoryId ?? ''}
                    onChange={(e) => setCategory.mutate({ t, categoryId: e.target.value || null })}
                    className={selectClass}
                  >
                    <option value="">Uncategorized</option>
                    {t.type === 'EXPENSE' ? (
                      options(expense)
                    ) : cards.has(t.accountId) ? (
                      <>
                        <optgroup label="Refund of">{options(expense)}</optgroup>
                        <optgroup label="Income">{options(income)}</optgroup>
                      </>
                    ) : (
                      options(income)
                    )}
                  </select>
                )}
              </td>
              <td className="py-1.5 text-right">
                <MoneyText value={t.amount} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function options(categories: Category[]) {
  return categories.map((c) => (
    <option key={c.id} value={c.id}>
      {c.name}
      {c.excluded ? ' (not spending)' : ''}
    </option>
  ));
}
