'use client';

import { accountColor } from '../lib/accountColor';
import { formatShortDate } from '../lib/format';
import { useAccounts } from '../lib/hooks/useAccounts';
import { useCategories } from '../lib/hooks/useCategories';
import { useSetCategory } from '../lib/hooks/useCategoryRules';
import type { Category, Transaction } from '../lib/types';
import { ErrorBanner } from './ErrorBanner';
import { MoneyText } from './MoneyText';

const selectClass = 'h-9 max-w-48 rounded-lg border border-line bg-bg px-2 text-[13px]';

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
  const colors = new Map(accounts.map((a, i) => [a.id, accountColor(i)]));

  return (
    <div className="space-y-2">
      {setCategory.error && <ErrorBanner error={setCategory.error} />}
      <div className="overflow-x-auto">
        <table aria-label={label} className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="px-2 py-2 font-medium">Date</th>
              <th className="py-2 pr-3 font-medium">Description</th>
              <th className="py-2 pr-3 font-medium">Category</th>
              <th className="px-2 py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className="whitespace-nowrap px-2 py-2 text-muted">{formatShortDate(t.occurredOn)}</td>
                <td className="py-2 pr-3">
                  <span className="block font-medium">{t.description}</span>
                  {showAccount && (
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ background: colors.get(t.accountId) }} />
                      {t.accountName}
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3">
                  {t.type === 'TRANSFER' ? (
                    <span className="rounded-full bg-raised px-2 py-0.5 text-xs text-muted">Transfer</span>
                  ) : (
                    <select
                      aria-label={`${t.description} category`}
                      value={t.categoryId ?? ''}
                      onChange={(e) =>
                        setCategory.mutate({
                          t,
                          categoryId: e.target.value || null,
                        })
                      }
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
                <td className={`whitespace-nowrap px-2 py-2 text-right font-medium ${t.amount > 0 ? 'text-good' : ''}`}>
                  {t.amount > 0 && '+'}
                  <MoneyText value={t.amount} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
