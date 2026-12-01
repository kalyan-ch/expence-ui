import { apiFetch } from './client';
import type { ImportPreview, ImportResult } from '../types';

const API_ORIGIN = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

/** Columns are header names. The amount is one signed `amountColumn`, or `debitColumn` (out) and `creditColumn` (in). */
export interface ImportCsvInput {
  file: File;
  accountId: string;
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  dateFormat: string;
  /** The card's own category column; purchases no rule matched are filed by it. */
  categoryColumn?: string;
  /** For card statements that show a purchase as positive. */
  invertAmounts?: boolean;
  /** Checks the file without saving anything. */
  dryRun?: boolean;
}

export function previewCsv(file: File): Promise<ImportPreview> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<ImportPreview>('/import/preview', { method: 'POST', body: form });
}

export function importCsv({ file, ...fields }: ImportCsvInput): Promise<ImportResult> {
  const form = new FormData();
  form.append('file', file);
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined && value !== '') form.append(name, String(value));
  }
  return apiFetch<ImportResult>('/import/transactions', { method: 'POST', body: form });
}

export function exportCsvUrl(from: string, to: string): string {
  return `${API_ORIGIN}/api/export/transactions.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}
