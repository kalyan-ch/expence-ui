import { formatShortDate, isoDate } from './format';
import type { MonthItemInput } from './api/months';
import type { RecurringItemInput } from './api/recurringItems';
import type { MonthItem, RecurringItem } from './types';

/** Rules about a month's bills, shared by the Bills page and Home. */

/** Due date in the plan month; a day past a short month's end falls on its last day. */
export function dueDate(month: string, day: number): string {
  const [year, mon] = month.split('-').map(Number);
  return isoDate(new Date(year, mon - 1, Math.min(day, new Date(year, mon, 0).getDate())));
}

export const isPaid = (b: MonthItem) => b.status === 'PAID';
export const isOverdue = (b: MonthItem, month: string, today: string) =>
  !isPaid(b) && b.amount != null && b.billingDay != null && dueDate(month, b.billingDay) < today;

/** Paid or not, a bill shows when it's due; only an unpaid one can be overdue or due today. */
export function dueText(b: MonthItem, month: string, today: string) {
  // A bill with no day on its template (groceries, savings) is just undated, not missing something.
  if (b.billingDay == null) return '—';
  const due = dueDate(month, b.billingDay);
  if (isOverdue(b, month, today)) return `Overdue since ${formatShortDate(due)}`;
  return due === today && !isPaid(b) ? 'Due today' : `Due ${formatShortDate(due)}`;
}


/** Unticking a bill whose scheduled day has passed clears that day too, or the next load would mark it paid again. */
export function paidChange(b: MonthItem, paid: boolean, today: string): Partial<MonthItemInput> {
  if (paid) return { status: 'PAID', paidOn: today };
  return { status: 'PENDING', paidOn: null, ...(b.scheduledOn && b.scheduledOn <= today ? { scheduledOn: null } : {}) };
}

export function toInput(b: MonthItem, change: Partial<MonthItemInput> = {}): MonthItemInput {
  const { name, kind, accountId, amount, billingDay, status, paidOn, inExpenditure, scheduledOn } = b;
  return { name, kind, accountId, amount, billingDay, status, paidOn, inExpenditure, scheduledOn, ...change };
}

export function recurringInput(r: RecurringItem, change: Partial<RecurringItemInput> = {}): RecurringItemInput {
  const { name, kind, accountId, defaultAmount, billingDay, sortOrder, active, frequency, secondDay, anchorDate, inExpenditure, cardAccountId } = r;
  return { name, kind, accountId, defaultAmount, billingDay, sortOrder, active, frequency, secondDay, anchorDate, inExpenditure, cardAccountId, ...change };
}
