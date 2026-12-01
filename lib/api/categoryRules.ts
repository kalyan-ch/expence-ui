import { apiFetch } from './client';
import type { CategoryRule, Merchant } from '../types';

export function listRules(): Promise<CategoryRule[]> {
  return apiFetch<CategoryRule[]>('/category-rules');
}

/** Saves the rule (or moves an existing pattern) and files matching uncategorised transactions. */
export function saveRule(body: { pattern: string; categoryId: string }): Promise<{ rule: CategoryRule; applied: number }> {
  return apiFetch('/category-rules', { method: 'POST', body: JSON.stringify(body) });
}

export function deleteRule(id: string): Promise<void> {
  return apiFetch<void>(`/category-rules/${id}`, { method: 'DELETE' });
}

/** Runs every rule over what is still uncategorised. */
export function applyRules(): Promise<{ applied: number }> {
  return apiFetch('/category-rules/apply', { method: 'POST' });
}

export function listMerchants(): Promise<Merchant[]> {
  return apiFetch<Merchant[]>('/category-rules/merchants');
}
