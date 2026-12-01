'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applyRules, deleteRule, listMerchants, listRules, saveRule } from '../api/categoryRules';
import { updateTransaction } from '../api/transactions';
import type { Transaction } from '../types';

export function useRules() {
  return useQuery({ queryKey: ['category-rules'], queryFn: listRules });
}

export function useMerchants() {
  return useQuery({ queryKey: ['merchants'], queryFn: listMerchants });
}

/** Categorising moves report totals and empties merchants from the to-do list. */
function invalidateAfterCategorizing(qc: ReturnType<typeof useQueryClient>) {
  for (const key of ['category-rules', 'merchants', 'transactions', 'reports']) qc.invalidateQueries({ queryKey: [key] });
}

export function useSaveRule() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: saveRule, onSuccess: () => invalidateAfterCategorizing(qc) });
}

export function useApplyRules() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: applyRules, onSuccess: () => invalidateAfterCategorizing(qc) });
}

export function useDeleteRule() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteRule, onSuccess: () => invalidateAfterCategorizing(qc) });
}

/** Re-files one transaction. A PUT replaces the row, so the rest is sent unchanged; the API takes the amount unsigned. */
export function useSetCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ t, categoryId }: { t: Transaction; categoryId: string | null }) =>
      updateTransaction(t.id, {
        accountId: t.accountId,
        categoryId,
        amount: Math.abs(t.amount),
        type: t.type as 'INCOME' | 'EXPENSE',
        occurredOn: t.occurredOn,
        description: t.description,
      }),
    onSuccess: () => {
      invalidateAfterCategorizing(qc);
      qc.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}
