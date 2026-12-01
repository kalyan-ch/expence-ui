import type { AccountType } from './types';
import type { ImportCsvInput } from './api/csv';

/** Java `DateTimeFormatter` patterns. `M` and `d` read one or two digits, so 11/3 and 11/03 both parse. */
export const DATE_FORMATS = [
  { value: 'M/d/yyyy', label: '11/3/2026' },
  { value: 'M/d/yy', label: '11/3/26' },
  { value: 'yyyy-MM-dd', label: '2026-11-03' },
  { value: 'd/M/yyyy', label: '3/11/2026 (day first)' },
  { value: 'M-d-yyyy', label: '11-3-2026' },
];

/** Which column is which. `mode` picks one signed amount column or separate debit and credit columns. */
export interface Mapping {
  dateColumn: string;
  descriptionColumn: string;
  mode: 'amount' | 'debitCredit';
  amountColumn: string;
  debitColumn: string;
  creditColumn: string;
  dateFormat: string;
  invertAmounts: boolean;
  /** The card's own category column, if the file has one. */
  categoryColumn: string;
}

/** The first header matching each pattern in turn, so exact names beat loose ones. */
function find(headers: string[], ...patterns: RegExp[]) {
  for (const p of patterns) {
    const h = headers.find((h) => p.test(h.trim()));
    if (h) return h;
  }
  return '';
}

/** A statement amount like `$1,234.56`, `(12.00)` or `12.00-`; NaN if it isn't one. */
export function parseAmount(raw: string) {
  const s = raw.replace(/[$,\s]/g, '');
  const negative = /^\(.*\)$/.test(s) || s.endsWith('-');
  const n = Number(s.replace(/^\((.*)\)$/, '$1').replace(/-$/, ''));
  return negative ? -n : n;
}

export function guessDateFormat(sample = '') {
  const s = sample.trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) return 'yyyy-MM-dd';
  if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(s)) return 'M/d/yy';
  if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(s)) return 'M-d-yyyy';
  if (Number(s.split('/')[0]) > 12) return 'd/M/yyyy';
  return 'M/d/yyyy';
}

/**
 * A first guess from the headers banks actually use (Chase, Amex, Citi, Capital One, Discover, Bank of America).
 * On a card account, mostly-positive amounts mean the card shows purchases as positive, so they're flipped.
 */
export function guessMapping(headers: string[], rows: string[][], accountType?: AccountType): Mapping {
  const dateColumn = find(headers, /^trans(action|\.)? ?date$/i, /^date$/i, /^post(ing|ed)? ?date$/i, /date/i);
  const amountColumn = find(headers, /^amount$/i, /amount/i);
  const column = (name: string) => rows.map((r) => r[headers.indexOf(name)] ?? '').filter((v) => v.trim());
  const amounts = column(amountColumn).map(parseAmount).filter((n) => n);
  return {
    dateColumn,
    descriptionColumn: find(headers, /^description$/i, /^(payee|merchant|name)$/i, /description|payee|merchant|memo/i),
    mode: amountColumn ? 'amount' : 'debitCredit',
    amountColumn,
    debitColumn: find(headers, /debit|withdrawal|money out/i),
    creditColumn: find(headers, /credit|deposit|money in/i),
    dateFormat: guessDateFormat(column(dateColumn)[0]),
    invertAmounts: accountType === 'CREDIT_CARD' && amounts.filter((n) => n > 0).length > amounts.length / 2,
    categoryColumn: find(headers, /^category$/i, /category/i),
  };
}

export function isComplete(m: Mapping) {
  return !!(m.dateColumn && m.descriptionColumn && m.dateFormat && (m.mode === 'amount' ? m.amountColumn : m.debitColumn || m.creditColumn));
}

/** Only the amount columns for the chosen mode are sent; the sign flip only applies to one signed column. */
export function toImportInput(file: File, accountId: string, m: Mapping): ImportCsvInput {
  const signed = m.mode === 'amount';
  return {
    file,
    accountId,
    dateColumn: m.dateColumn,
    descriptionColumn: m.descriptionColumn,
    dateFormat: m.dateFormat,
    ...(m.categoryColumn && { categoryColumn: m.categoryColumn }),
    ...(signed ? { amountColumn: m.amountColumn, invertAmounts: m.invertAmounts } : { debitColumn: m.debitColumn, creditColumn: m.creditColumn }),
  };
}
