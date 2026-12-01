import { apiFetch } from './client';
import type { Subscription, SubscriptionCycle, SubscriptionSuggestion } from '../types';

export interface SubscriptionInput {
  name: string;
  amount: number;
  cycle: SubscriptionCycle;
  nextRenewal?: string | null;
  accountId?: string | null;
  categoryId?: string | null;
  /** Merchant words its charges contain; left blank, the name is used. */
  matchPattern?: string | null;
  /** False cancels it. */
  active?: boolean;
  notes?: string | null;
}

export function listSubscriptions(): Promise<Subscription[]> {
  return apiFetch<Subscription[]>('/subscriptions');
}

export function createSubscription(body: SubscriptionInput): Promise<Subscription> {
  return apiFetch<Subscription>('/subscriptions', { method: 'POST', body: JSON.stringify(body) });
}

export function updateSubscription(id: string, body: SubscriptionInput): Promise<Subscription> {
  return apiFetch<Subscription>(`/subscriptions/${id}`, { method: 'PUT', body: JSON.stringify(body) });
}

export function deleteSubscription(id: string): Promise<void> {
  return apiFetch<void>(`/subscriptions/${id}`, { method: 'DELETE' });
}

export function listSuggestions(): Promise<SubscriptionSuggestion[]> {
  return apiFetch<SubscriptionSuggestion[]>('/subscriptions/suggestions');
}

export function dismissSuggestion(key: string): Promise<void> {
  return apiFetch<void>('/subscriptions/suggestions/dismiss', { method: 'POST', body: JSON.stringify({ key }) });
}
