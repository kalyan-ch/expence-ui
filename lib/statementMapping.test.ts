import { describe, expect, it } from 'vitest';
import { guessDateFormat, guessMapping, parseAmount, toImportInput } from './statementMapping';

describe('guessMapping', () => {
  it('reads a Chase checking export', () => {
    const headers = ['Details', 'Posting Date', 'Description', 'Amount', 'Type', 'Balance', 'Check or Slip #'];
    const m = guessMapping(headers, [['DEBIT', '10/28/2026', 'TRADER JOES', '-54.20', 'DEBIT_CARD', '2915.91', '']], 'CHECKING');
    expect(m).toMatchObject({ dateColumn: 'Posting Date', descriptionColumn: 'Description', mode: 'amount', amountColumn: 'Amount', dateFormat: 'M/d/yyyy', invertAmounts: false, categoryColumn: '' });
    expect(toImportInput(new File([''], 's.csv'), 'a1', m)).not.toHaveProperty('categoryColumn');
  });

  it('prefers the transaction date and keeps negative card purchases as they are (Chase card)', () => {
    const headers = ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount', 'Memo'];
    const m = guessMapping(headers, [['11/01/2026', '11/02/2026', 'NETFLIX', 'Bills', 'Sale', '-15.49', ''], ['11/03/2026', '11/03/2026', 'PAYMENT', '', 'Payment', '255.29', '']], 'CREDIT_CARD');
    expect(m).toMatchObject({ dateColumn: 'Transaction Date', descriptionColumn: 'Description', invertAmounts: false, categoryColumn: 'Category' });
    expect(toImportInput(new File([''], 's.csv'), 'a3', m)).toMatchObject({ categoryColumn: 'Category' });
  });

  it('flips a card statement that shows purchases as positive (Amex)', () => {
    const rows = [['11/02/26', 'WHOLE FOODS', '86.40'], ['11/02/26', 'SHELL', '41.10'], ['11/03/26', 'AUTOPAY PAYMENT', '-433.14']];
    expect(guessMapping(['Date', 'Description', 'Amount'], rows, 'CREDIT_CARD')).toMatchObject({ dateFormat: 'M/d/yy', invertAmounts: true });
    expect(guessMapping(['Date', 'Description', 'Amount'], rows, 'CHECKING').invertAmounts).toBe(false);
  });

  it('uses debit and credit columns when there is no amount column (Capital One)', () => {
    const headers = ['Transaction Date', 'Posted Date', 'Card No.', 'Description', 'Category', 'Debit', 'Credit'];
    expect(guessMapping(headers, [['2026-11-01', '2026-11-02', '1234', 'UBER', 'Other', '18.00', '']], 'CREDIT_CARD')).toMatchObject({
      mode: 'debitCredit',
      debitColumn: 'Debit',
      creditColumn: 'Credit',
      dateFormat: 'yyyy-MM-dd',
      invertAmounts: false,
    });
  });
});

describe('statement helpers', () => {
  it.each([
    ['$1,234.56', 1234.56],
    ['(12.00)', -12],
    ['12.00-', -12],
    ['-$5.10', -5.1],
  ])('parseAmount(%s)', (raw, n) => expect(parseAmount(raw)).toBe(n));

  it.each([
    ['11/3/2026', 'M/d/yyyy'],
    ['25/10/2026', 'd/M/yyyy'],
    ['11-03-2026', 'M-d-yyyy'],
    [undefined, 'M/d/yyyy'],
  ])('guessDateFormat(%s)', (sample, format) => expect(guessDateFormat(sample)).toBe(format));

  it('sends only the amount fields for the chosen mode', () => {
    const file = new File([''], 's.csv');
    const base = { categoryColumn: '', dateColumn: 'Date', descriptionColumn: 'Description', amountColumn: 'Amount', debitColumn: 'Debit', creditColumn: 'Credit', dateFormat: 'M/d/yyyy', invertAmounts: true };
    expect(toImportInput(file, 'a1', { ...base, mode: 'amount' })).not.toHaveProperty('debitColumn');
    expect(toImportInput(file, 'a1', { ...base, mode: 'debitCredit' })).not.toHaveProperty('invertAmounts');
  });
});
