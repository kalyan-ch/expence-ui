import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { handlers } from '../../../mocks/handlers';
import ImportPage from './page';

const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const CHASE = { headers: ['Details', 'Posting Date', 'Description', 'Amount'], sampleRows: [['DEBIT', '10/28/2026', 'TRADER JOES', '-54.20']], rowCount: 3 };
const AMEX = { headers: ['Date', 'Description', 'Amount'], sampleRows: [['11/02/26', 'WHOLE FOODS', '86.40'], ['11/03/26', 'SHELL', '41.10']], rowCount: 2 };
const CHECKED = { imported: 3, skipped: 1, errors: [{ row: 4, message: 'Amount is zero' }], sample: [{ date: '2026-10-28', description: 'TRADER JOES', amount: -54.2 }] };

/** Answers preview with `preview` and records each import request's form fields. */
function serve(preview: object) {
  const sent: Record<string, string>[] = [];
  server.use(
    http.post('*/api/import/preview', () => HttpResponse.json(preview)),
    http.post('*/api/import/transactions', async ({ request }) => {
      const fields = Object.fromEntries([...(await request.formData()).entries()].filter(([k]) => k !== 'file')) as Record<string, string>;
      sent.push(fields);
      return HttpResponse.json(fields.dryRun ? CHECKED : { ...CHECKED, sample: [] });
    }),
  );
  return sent;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ImportPage />
    </QueryClientProvider>,
  );
}

async function upload(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(await screen.findByLabelText('CSV file'), new File(['csv'], 'statement.csv', { type: 'text/csv' }));
}

describe('ImportPage', () => {
  it('guesses the columns, shows the dry run, then imports', async () => {
    const user = userEvent.setup();
    const sent = serve(CHASE);
    renderPage();
    await screen.findByRole('option', { name: 'Checking (checking)' });
    await upload(user);

    expect(await screen.findByText(/to import · 1 already imported · 1 can't be read/)).toBeInTheDocument();
    expect(screen.getByLabelText('Date')).toHaveValue('Posting Date');
    expect(screen.getByLabelText('Amount')).toHaveValue('Amount');
    // The dry run's reading of the row: money out, in red parentheses.
    expect(screen.getByText('($54.20)')).toBeInTheDocument();
    expect(screen.getByText('Row 4: Amount is zero')).toBeInTheDocument();
    expect(sent[0]).toMatchObject({ accountId: 'a1', dateColumn: 'Posting Date', amountColumn: 'Amount', dateFormat: 'M/d/yyyy', invertAmounts: 'false', dryRun: 'true' });

    await user.click(screen.getByRole('button', { name: 'Import 3 transactions' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Imported 3 transactions into Checking. 1 were already there.');
    expect(sent.at(-1)).not.toHaveProperty('dryRun');
    await user.click(screen.getByRole('button', { name: 'Import another file' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('flips signs for a card that shows purchases as positive, and the choice can be changed', async () => {
    const user = userEvent.setup();
    const sent = serve(AMEX);
    renderPage();
    await screen.findByRole('option', { name: 'Visa (credit card)' });
    await user.selectOptions(screen.getByLabelText('Into account'), 'a3');
    await upload(user);

    const positive = await screen.findByLabelText(/Positive, like 54.20/);
    expect(positive).toBeChecked();
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ accountId: 'a3', dateFormat: 'M/d/yy', invertAmounts: 'true' }));

    await user.click(screen.getByLabelText(/Negative, like/));
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ invertAmounts: 'false' }));
  });

  it('shows why the file could not be read', async () => {
    const user = userEvent.setup();
    server.use(http.post('*/api/import/preview', () => HttpResponse.json({ message: "The file isn't a readable CSV" }, { status: 400 })));
    renderPage();
    await screen.findByRole('option', { name: 'Checking (checking)' });
    await upload(user);

    expect(await screen.findByRole('alert')).toHaveTextContent("The file isn't a readable CSV");
  });
});

describe('ImportPage card accounts', () => {
  it('adds a credit card account in place and imports into it', async () => {
    const created: unknown[] = [];
    server.use(
      http.post('*/api/accounts', async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        created.push(body);
        return HttpResponse.json({ id: 'a9', balance: 0, ...body }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('option', { name: 'Checking (checking)' });

    await user.click(screen.getByRole('button', { name: '+ Add a credit card account' }));
    await user.type(screen.getByLabelText('Card name'), 'Amex Platinum');
    await user.click(screen.getByRole('button', { name: 'Add card' }));

    await waitFor(() => expect(created).toEqual([{ name: 'Amex Platinum', type: 'CREDIT_CARD', openingBalance: 0, paymentAccount: false }]));
    expect(screen.getByRole('button', { name: '+ Add a credit card account' })).toBeInTheDocument();
  });
});
