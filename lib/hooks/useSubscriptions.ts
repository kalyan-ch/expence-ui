'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSubscription,
  deleteSubscription,
  dismissSuggestion,
  listSubscriptions,
  listSuggestions,
  updateSubscription,
  type SubscriptionInput,
} from '../api/subscriptions';

export function useSubscriptions() {
  return useQuery({ queryKey: ['subscriptions'], queryFn: listSubscriptions });
}

export function useSuggestions() {
  return useQuery({ queryKey: ['subscriptions', 'suggestions'], queryFn: listSuggestions });
}

/** Tracking or dismissing a merchant changes the suggestions too, so every write refreshes both. */
function useSubscriptionMutation<V>(fn: (vars: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['subscriptions'] }) });
}

export const useCreateSubscription = () => useSubscriptionMutation((body: SubscriptionInput) => createSubscription(body));
export const useUpdateSubscription = () =>
  useSubscriptionMutation(({ id, body }: { id: string; body: SubscriptionInput }) => updateSubscription(id, body));
export const useDeleteSubscription = () => useSubscriptionMutation((id: string) => deleteSubscription(id));
export const useDismissSuggestion = () => useSubscriptionMutation((key: string) => dismissSuggestion(key));
