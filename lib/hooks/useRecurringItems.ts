'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRecurringItem,
  deleteRecurringItem,
  listRecurringItems,
  updateRecurringItem,
} from '../api/recurringItems';
import type { RecurringItemInput } from '../api/recurringItems';

export function useRecurringItems() {
  return useQuery({ queryKey: ['recurring-items'], queryFn: listRecurringItems });
}

function useRecurringMutation<V>(fn: (vars: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // A new item also joins months already opened, and a new card bill may create its card account.
    onSuccess: () => {
      for (const key of ['recurring-items', 'months', 'accounts']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

export const useCreateRecurringItem = () =>
  useRecurringMutation((body: RecurringItemInput) => createRecurringItem(body));

export const useUpdateRecurringItem = () =>
  useRecurringMutation(({ id, body }: { id: string; body: RecurringItemInput }) => updateRecurringItem(id, body));

export const useDeleteRecurringItem = () => useRecurringMutation((id: string) => deleteRecurringItem(id));
