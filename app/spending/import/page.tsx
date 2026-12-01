'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorBanner } from '../../../components/ErrorBanner';
import { MoneyText } from '../../../components/MoneyText';
import { PageHeader } from '../../../components/PageHeader';
import { formatDate } from '../../../lib/format';
import { useAccounts, useCreateAccount } from '../../../lib/hooks/useAccounts';
import { useImportCheck, useImportCsv, usePreviewCsv } from '../../../lib/hooks/useImport';
import { DATE_FORMATS, guessMapping, isComplete, toImportInput, type Mapping } from '../../../lib/statementMapping';
import type { Account, ImportPreview, ImportResult } from '../../../lib/types';

const inputClass = 'w-full rounded border border-black/20 bg-transparent px-2 py-1.5 dark:border-white/20';
const primaryClass = 'rounded bg-black px-3 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black';
const secondaryClass =
  'rounded border border-black/20 px-3 py-2 text-sm hover:bg-black/5 dark:border-white/25 dark:hover:bg-white/10';
const MAX_ERRORS = 10;

/** Bank and credit card statements: pick the file, check the columns against a dry run, then import. */
export default function ImportPage() {
  const { data: accounts = [], error: accountsError } = useAccounts();
  // An account page's "Import statement" link picks the account.
  const [accountId, setAccountId] = useState(useSearchParams().get('account') ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  // A new key clears the file input after an import.
  const [round, setRound] = useState(0);
  const preview = usePreviewCsv();
  const run = useImportCsv();

  const account = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const input = file && account && mapping && isComplete(mapping) ? toImportInput(file, account.id, mapping) : null;
  const check = useImportCheck(run.isSuccess ? null : input);

  /** The sign guess depends on the account type, so it is redone when either changes. */
  function guess(p: ImportPreview | undefined, a: Account | undefined) {
    setMapping(p ? guessMapping(p.headers, p.sampleRows, a?.type) : null);
  }

  async function pick(f: File | null) {
    setFile(f);
    run.reset();
    guess(undefined, account);
    if (f) guess(await preview.mutateAsync(f).catch(() => undefined), account);
  }

  function again() {
    run.reset();
    preview.reset();
    setFile(null);
    setMapping(null);
    setRound(round + 1);
  }

  return (
    <section className="space-y-6">
      <PageHeader title="Import a statement" />
      {accountsError && <ErrorBanner error={accountsError} />}

      <Card title="1. Statement">
        <p className="opacity-70">
          Download a CSV from your bank or card&apos;s website. It&apos;s usually under Activity or Statements, as Download → CSV.
          Re-importing an overlapping statement is fine: rows already imported are skipped.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Labelled label="Into account">
            <select
              value={account?.id ?? ''}
              onChange={(e) => {
                setAccountId(e.target.value);
                guess(preview.data, accounts.find((a) => a.id === e.target.value));
              }}
              className={inputClass}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.type.replace('_', ' ').toLowerCase()})
                </option>
              ))}
            </select>
          </Labelled>
          <Labelled label="CSV file">
            <input
              key={round}
              type="file"
              accept=".csv,text/csv"
              disabled={!account}
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
              className="w-full text-sm file:mr-3 file:rounded file:border-0 file:bg-black/10 file:px-3 file:py-1.5 dark:file:bg-white/15"
            />
          </Labelled>
        </div>
        <NewCardAccount
          onCreated={(a) => {
            setAccountId(a.id);
            guess(preview.data, a);
          }}
        />
        {preview.error && <ErrorBanner error={preview.error} />}
      </Card>

      {run.data && account ? (
        <Done result={run.data} account={account.name} onAgain={again} />
      ) : (
        preview.data &&
        mapping && (
          <>
            <Columns preview={preview.data} mapping={mapping} onChange={setMapping} />
            <Card title="3. Check and import">
              {!input ? (
                <p className="opacity-70">Pick the date, description and amount columns.</p>
              ) : check.error ? (
                <ErrorBanner error={check.error} />
              ) : !check.data ? (
                <p className="opacity-70">Checking the file…</p>
              ) : (
                <Check result={check.data} />
              )}
              {run.error && <ErrorBanner error={run.error} />}
              <button
                onClick={() => input && run.mutate(input)}
                disabled={!check.data?.imported || run.isPending}
                className={primaryClass}
              >
                {run.isPending ? 'Importing…' : check.data ? `Import ${check.data.imported} transactions` : 'Import'}
              </button>
            </Card>
          </>
        )
      )}
    </section>
  );
}

/** A card statement needs its own account; cards usually exist only as bills until one is imported. */
function NewCardAccount({ onCreated }: { onCreated: (a: Account) => void }) {
  const create = useCreateAccount();
  const [name, setName] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const account = await create.mutateAsync({ name: name!.trim(), type: 'CREDIT_CARD', openingBalance: 0, paymentAccount: false });
    setName(null);
    onCreated(account);
  }

  if (name === null) {
    return (
      <button type="button" onClick={() => setName('')} className="text-left underline decoration-dotted underline-offset-4 opacity-80 hover:opacity-100">
        + Add a credit card account
      </button>
    );
  }
  return (
    <form onSubmit={add} className="flex flex-wrap items-center gap-2">
      <input
        aria-label="Card name"
        placeholder="e.g. Amex Platinum"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        className={`${inputClass} max-w-64`}
      />
      <button type="submit" disabled={!name.trim() || create.isPending} className={primaryClass}>
        Add card
      </button>
      <button type="button" onClick={() => setName(null)} className={secondaryClass}>
        Cancel
      </button>
      {create.error && <ErrorBanner error={create.error} />}
    </form>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-lg border border-black/10 p-4 text-sm dark:border-white/15">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </div>
  );
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

function ColumnSelect({ label, value, headers, onChange }: { label: string; value: string; headers: string[]; onChange: (v: string) => void }) {
  return (
    <Labelled label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="">None</option>
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
    </Labelled>
  );
}

function Columns({ preview, mapping, onChange }: { preview: ImportPreview; mapping: Mapping; onChange: (m: Mapping) => void }) {
  const set = (patch: Partial<Mapping>) => onChange({ ...mapping, ...patch });
  const { headers } = preview;
  return (
    <Card title="2. Columns">
      <p className="opacity-70">
        Guessed from the file&apos;s headers ({preview.rowCount} rows). Fix anything that&apos;s wrong; the check below updates as you go.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <ColumnSelect label="Date" value={mapping.dateColumn} headers={headers} onChange={(v) => set({ dateColumn: v })} />
        <Labelled label="Date format">
          <select value={mapping.dateFormat} onChange={(e) => set({ dateFormat: e.target.value })} className={inputClass}>
            {DATE_FORMATS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </Labelled>
        <ColumnSelect label="Description" value={mapping.descriptionColumn} headers={headers} onChange={(v) => set({ descriptionColumn: v })} />
        <ColumnSelect
          label="Card's category (optional)"
          value={mapping.categoryColumn}
          headers={headers}
          onChange={(v) => set({ categoryColumn: v })}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 font-medium">Amounts are in</legend>
        <Radio name="mode" checked={mapping.mode === 'amount'} onChange={() => set({ mode: 'amount' })} label="One amount column" />
        <Radio name="mode" checked={mapping.mode === 'debitCredit'} onChange={() => set({ mode: 'debitCredit' })} label="Separate debit and credit columns" />
      </fieldset>

      {mapping.mode === 'amount' ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <ColumnSelect label="Amount" value={mapping.amountColumn} headers={headers} onChange={(v) => set({ amountColumn: v })} />
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="mb-1 font-medium">In this file, a purchase shows as</legend>
            <Radio
              name="sign"
              checked={!mapping.invertAmounts}
              onChange={() => set({ invertAmounts: false })}
              label="Negative, like −54.20 (bank accounts, Chase cards)"
            />
            <Radio
              name="sign"
              checked={mapping.invertAmounts}
              onChange={() => set({ invertAmounts: true })}
              label="Positive, like 54.20 (Amex, Discover)"
            />
          </fieldset>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <ColumnSelect label="Debit (money out)" value={mapping.debitColumn} headers={headers} onChange={(v) => set({ debitColumn: v })} />
          <ColumnSelect label="Credit (money in)" value={mapping.creditColumn} headers={headers} onChange={(v) => set({ creditColumn: v })} />
        </div>
      )}

      <details>
        <summary className="cursor-pointer opacity-70">First rows of the file</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-black/10 text-left dark:border-white/15">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="py-1 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.sampleRows.map((row, i) => (
                <tr key={i} className="border-b border-black/5 dark:border-white/10">
                  {headers.map((h, j) => (
                    <td key={h} className="py-1 pr-3 whitespace-nowrap">
                      {row[j]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}

function Radio({ name, checked, onChange, label }: { name: string; checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex items-center gap-2">
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}

/** The dry run: counts, the rows as the API read them, and the rows it couldn't read. */
function Check({ result }: { result: ImportResult }) {
  return (
    <div className="space-y-3">
      <p>
        <strong>{result.imported}</strong> to import · {result.skipped} already imported · {result.errors.length} can&apos;t be read
      </p>
      {result.sample.length > 0 && (
        <>
          <p className="opacity-70">Check the dates and signs: money out should be red.</p>
          <table className="w-full">
            <thead className="border-b border-black/10 text-left text-xs uppercase tracking-wide opacity-60 dark:border-white/15">
              <tr>
                <th className="py-1">Date</th>
                <th className="py-1">Description</th>
                <th className="py-1">Category</th>
                <th className="py-1 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {result.sample.map((r, i) => (
                <tr key={i} className="border-b border-black/5 dark:border-white/10">
                  <td className="py-1 whitespace-nowrap">{formatDate(r.date)}</td>
                  <td className="py-1">{r.description}</td>
                  <td className="py-1 opacity-70">{r.category ?? '—'}</td>
                  <td className="py-1 text-right">
                    <MoneyText value={r.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <Errors result={result} />
    </div>
  );
}

function Errors({ result }: { result: ImportResult }) {
  if (!result.errors.length) return null;
  return (
    <div>
      <p className="font-medium">Rows that will be left out</p>
      <ul className="list-disc pl-5 opacity-80">
        {result.errors.slice(0, MAX_ERRORS).map((e) => (
          <li key={e.row}>
            Row {e.row}: {e.message}
          </li>
        ))}
        {result.errors.length > MAX_ERRORS && <li>… and {result.errors.length - MAX_ERRORS} more</li>}
      </ul>
    </div>
  );
}

function Done({ result, account, onAgain }: { result: ImportResult; account: string; onAgain: () => void }) {
  return (
    <Card title="Imported">
      <p role="status">
        Imported <strong>{result.imported}</strong> transactions into {account}.
        {result.skipped > 0 && ` ${result.skipped} were already there.`}
      </p>
      <Errors result={result} />
      <button onClick={onAgain} className={secondaryClass}>
        Import another file
      </button>
    </Card>
  );
}
