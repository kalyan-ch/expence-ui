/**
 * Types mirroring the API DTOs (see the Phase 1 design spec, "API").
 * Money is a JSON number; transaction amounts are signed — income positive,
 * expense negative, transfer legs opposite and equal.
 */

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CREDIT_CARD' | 'CASH';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalance: number;
  /** Computed per request: openingBalance + sum of the account's transactions. */
  balance: number;
  /** ISO date of the newest transaction, null with none: how current the imports are. */
  lastTransactionOn?: string | null;
  /** Bills and paychecks can only be assigned to payment accounts. */
  paymentAccount: boolean;
}

export type CategoryKind = 'INCOME' | 'EXPENSE';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  /** Seeded categories: renameable, never deletable. */
  isDefault: boolean;
  /** Money moving between your own accounts (a card payment): left out of reports. */
  excluded: boolean;
}

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export interface Transaction {
  id: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  /** Signed. */
  amount: number;
  type: TransactionType;
  /** ISO `YYYY-MM-DD`. */
  occurredOn: string;
  description: string | null;
  transferGroupId: string | null;
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Summary {
  /** `YYYY-MM`. */
  month: string;
  /** All accounts, all time — ignores `month`. */
  totalBalance: number;
  income: number;
  /** Positive magnitude. */
  expenses: number;
  /** income − expenses; may be negative. */
  savings: number;
}

export interface MonthlyPoint {
  /** `YYYY-MM`. */
  month: string;
  income: number;
  expenses: number;
}

export interface CategoryTotal {
  /** Null for the "Uncategorized" row. */
  categoryId: string | null;
  categoryName: string;
  total: number;
}

export interface ImportRowError {
  /** 1-based row number in the uploaded file. */
  row: number;
  message: string;
}

/** One row as the API read it: the check that the date and sign came out right. */
export interface ImportedRow {
  date: string;
  description: string;
  amount: number;
  /** Set when a saved rule filed the row. */
  category: string | null;
}

/** A skip is a row already in the ledger; an error is a row that couldn't be read. On a dry run `imported` is what would import. */
export interface ImportResult {
  imported: number;
  skipped: number;
  errors: ImportRowError[];
  /** The first 5 rows to import. */
  sample: ImportedRow[];
}

export interface ImportPreview {
  headers: string[];
  /** First 5 data rows. */
  sampleRows: string[][];
  /** Data rows in the whole file. */
  rowCount: number;
}

export interface Transfer {
  transferGroupId: string;
  fromTransactionId: string;
  toTransactionId: string;
}

/* Monthly bill plan (see the monthly bill plan design spec). Amounts are positive; kind decides direction. */

export type ItemKind = 'INCOME' | 'EXPENSE' | 'CARD_PAYMENT' | 'SAVINGS';
export type ItemStatus = 'PENDING' | 'PAID';
/** MONTHLY and TWICE_MONTHLY use fixed days; BIWEEKLY and WEEKLY count from `anchorDate`. */
export type ItemFrequency = 'MONTHLY' | 'TWICE_MONTHLY' | 'BIWEEKLY' | 'WEEKLY';

/** A bill or paycheck every new month copies. */
export interface RecurringItem {
  id: string;
  name: string;
  kind: ItemKind;
  accountId: string;
  accountName: string;
  /** Card payments only: the credit card account it pays into, where that card's statements are imported. */
  cardAccountId: string | null;
  cardAccountName: string | null;
  /** Null = blank cell, nothing due by default. */
  defaultAmount: number | null;
  /** Null for BIWEEKLY and WEEKLY, which have no fixed day. */
  billingDay: number | null;
  frequency: ItemFrequency;
  /** TWICE_MONTHLY only. */
  secondDay: number | null;
  /** BIWEEKLY and WEEKLY only: ISO `YYYY-MM-DD` of any known payday. */
  anchorDate: string | null;
  /** Counts toward the month's Expenditure; always false for pay. */
  inExpenditure: boolean;
  sortOrder: number;
  /** False = retired: kept for history, not copied into new months. */
  active: boolean;
}

/** One row of a month's sheet. */
export interface MonthItem {
  id: string;
  /** Null for a one-off row. */
  recurringItemId: string | null;
  name: string;
  kind: ItemKind;
  accountId: string;
  accountName: string;
  /** Card payments only: the credit card account it pays into, where that card's statements are imported. */
  cardAccountId: string | null;
  cardAccountName: string | null;
  amount: number | null;
  /** The same bill's amount last month: the estimate while `amount` is blank. */
  lastAmount: number | null;
  billingDay: number | null;
  inExpenditure: boolean;
  /** ISO `YYYY-MM-DD` the payment is set up to go out. Reminders skip the bill; on that day it is marked paid. */
  scheduledOn: string | null;
  sortOrder: number;
  status: ItemStatus;
  /** ISO `YYYY-MM-DD`; set only when PAID. */
  paidOn: string | null;
}

/** The sheet's right-hand table. remaining = startingBalance + income − expenses. */
export interface AccountTotals {
  accountId: string;
  accountName: string;
  /** Null until typed in from the bank app; counts as zero. */
  startingBalance: number | null;
  income: number;
  expenses: number;
  remaining: number;
}

export interface Month {
  /** `YYYY-MM`: the month the bills are paid. */
  month: string;
  /** Sorted by billing day, blank days last. */
  items: MonthItem[];
  accounts: AccountTotals[];
  /** Expenses + card payments + savings. */
  total: number;
  /** Total without savings. */
  expenditure: number;
  unpaidCount: number;
  unpaidTotal: number;
}

export interface MonthSummary {
  month: string;
  total: number;
  expenditure: number;
}

/** Files every transaction whose merchant contains `pattern` under the category. */
export interface CategoryRule {
  id: string;
  /** Lower case, letters only, as transactions are matched. */
  pattern: string;
  categoryId: string;
  categoryName: string;
  categoryKind: CategoryKind;
}

/** Uncategorised transactions from one merchant. `key` is what a rule would match; `total` is positive. */
export interface Merchant {
  key: string;
  example: string;
  type: TransactionType;
  /** Money in on a credit card: takes the purchase's expense category, so it nets against that spending. */
  refund: boolean;
  count: number;
  total: number;
}

export type SubscriptionCycle = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

/** A recurring charge being tracked; its charges are found among transactions by `matchPattern`. */
export interface Subscription {
  id: string;
  name: string;
  /** Price per cycle. */
  amount: number;
  cycle: SubscriptionCycle;
  /** The price spread over a month. */
  monthlyCost: number;
  /** The next renewal on or after today; null when cancelled or unknown. */
  nextRenewal: string | null;
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  matchPattern: string | null;
  active: boolean;
  cancelledOn: string | null;
  notes: string | null;
  lastChargedOn: string | null;
  lastChargedAmount: number | null;
  /** Matching charges in roughly the last year. */
  charges: number;
}

/** A merchant charging on a regular cycle that isn't tracked yet. */
export interface SubscriptionSuggestion {
  key: string;
  example: string;
  amount: number;
  cycle: SubscriptionCycle;
  monthlyCost: number;
  lastChargedOn: string;
  charges: number;
  accountId: string;
  accountName: string;
}
