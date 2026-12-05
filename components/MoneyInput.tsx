'use client';

import { useState } from 'react';
import { ApiError } from '../lib/api/client';

const AMOUNT = /^\d+(\.\d{1,2})?$/;
const BALANCE = /^-?\d+(\.\d{1,2})?$/;
const text = (v: number | null) => (v == null ? '' : v.toFixed(2));

/**
 * An always-visible money box: type and press Enter or leave the field to save, Escape to undo.
 * A bill amount may be cleared (blank = nothing entered yet); a balance may be negative but not blank.
 */
export function MoneyInput({
  value,
  label,
  balance,
  placeholder,
  className = '',
  onSave,
}: {
  value: number | null;
  label: string;
  balance?: boolean;
  placeholder?: string;
  className?: string;
  onSave: (value: number | null) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorId = `${label.replace(/\W+/g, '-')}-error`;

  async function save() {
    if (draft === null || busy) return;
    const v = draft.replace(/[$,\s]/g, '');
    const next = v === '' || (!balance && Number(v) === 0) ? null : Number(v);
    if (next === value) return setDraft(null);
    if ((balance && next === null) || (next !== null && !(balance ? BALANCE : AMOUNT).test(v))) {
      return setError(balance ? 'Enter a balance like 2915.91' : 'Enter an amount like 433.14');
    }
    setBusy(true);
    try {
      await onSave(next);
      setDraft(null);
      setError(null);
    } catch (err) {
      const fields = err instanceof ApiError && err.fieldErrors ? Object.values(err.fieldErrors) : [];
      setError(fields[0] ?? (err instanceof ApiError ? err.message : 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={`inline-flex flex-col items-end ${className}`}>
      <span
        className={`flex h-9 w-full items-center gap-1 rounded-lg border bg-bg px-2.5 focus-within:border-accent ${error ? 'border-red-500' : value == null ? 'border-warn/50' : 'border-line'}`}
      >
        <span aria-hidden="true" className="text-sm text-muted">
          $
        </span>
        <input
          inputMode="decimal"
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          placeholder={placeholder}
          value={draft ?? text(value)}
          disabled={busy}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') {
              setDraft(null);
              setError(null);
            }
          }}
          onBlur={save}
          className="w-full min-w-0 bg-transparent text-right text-sm tabular-nums outline-none placeholder:text-muted/70"
        />
      </span>
      {error && (
        <span id={errorId} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </span>
  );
}
