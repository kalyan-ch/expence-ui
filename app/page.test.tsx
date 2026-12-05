import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlers, monthFixture } from '../mocks/handlers';
import HomePage from './page';

const server = setupServer(...handlers);

beforeAll(() => server.listen());
// Only Date is faked, so MSW and React timers still run. The October fixture sheet is "this month".
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 13) }));
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <HomePage />
    </QueryClientProvider>,
  );
}

describe('HomePage', () => {
  it('lists bills due this week with overdue ones flagged, and a tick marks one paid', async () => {
    const puts: Record<string, unknown>[] = [];
    server.use(
      http.put('*/api/months/:month/items/:id', async ({ request }) => {
        puts.push((await request.json()) as Record<string, unknown>);
        // Every month change answers with the whole month.
        return HttpResponse.json(monthFixture);
      }),
    );
    const user = userEvent.setup();
    renderPage();

    const due = await screen.findByRole('list', { name: 'Bills due' });
    // Rent (1st) and Car (10th) are overdue; Amex on the 27th is more than a week out; Discover has no amount.
    expect(within(due).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Rent'),
      expect.stringContaining('Car'),
    ]);
    expect(within(due).getByText('Overdue since Oct 10')).toBeInTheDocument();
    expect(screen.getByText(/3 unpaid · \$2,823\.77 left to pay in Oct 2026/)).toBeInTheDocument();

    await user.click(within(due).getByRole('checkbox', { name: 'Car paid' }));
    await waitFor(() => expect(puts[0]).toMatchObject({ name: 'Car', status: 'PAID', paidOn: '2026-10-13' }));
  });

  it("forecasts each account's month end and flags a missing starting balance", async () => {
    renderPage();

    const left = await screen.findByRole('region', { name: 'Left at month end' });
    expect(within(left).getByText('$2,890.81')).toBeInTheDocument();
    expect(within(left).getByText('no starting balance yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Enter DCU's starting balance for Oct 2026" })).toHaveAttribute('href', '/bills');
  });

  it('turns loose ends into a to-do list', async () => {
    server.use(
      http.get('*/api/category-rules/merchants', () => HttpResponse.json([{ key: 'a' }, { key: 'b' }])),
      http.get('*/api/notifications/status', () => HttpResponse.json({ enabled: false, cron: '0 0 8 * * *', zone: 'UTC', leadDays: 3 })),
      http.get('*/api/accounts', () =>
        HttpResponse.json([
          { id: 'a1', name: 'Checking', type: 'CHECKING', openingBalance: 0, balance: 0, paymentAccount: true, lastTransactionOn: '2026-10-12' },
          { id: 'a3', name: 'Visa', type: 'CREDIT_CARD', openingBalance: 0, balance: 0, paymentAccount: false, lastTransactionOn: '2026-08-01' },
          { id: 'a4', name: 'Amex', type: 'CREDIT_CARD', openingBalance: 0, balance: 0, paymentAccount: false, lastTransactionOn: null },
        ]),
      ),
    );
    renderPage();

    expect(await screen.findByRole('link', { name: 'Categorize 2 merchants' })).toHaveAttribute('href', '/spending/categorize');
    expect(await screen.findByRole('link', { name: "Import Visa's statement (latest transaction Aug 1)" })).toHaveAttribute('href', '/spending/import');
    expect(screen.getByRole('link', { name: "Import Amex's statement (nothing imported yet)" })).toBeInTheDocument();
    // Checking had a transaction yesterday, so it isn't asked for.
    expect(screen.queryByRole('link', { name: /Import Checking/ })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Set up Discord bill reminders' })).toHaveAttribute('href', '/settings/notifications');
  });

  it("compares the month's spending with last month and names the top categories", async () => {
    server.use(
      http.get('*/api/reports/summary', ({ request }) => {
        const month = new URL(request.url).searchParams.get('month');
        return HttpResponse.json({ month, totalBalance: 0, income: 0, expenses: month === '2026-10' ? 150 : 100, savings: 0 });
      }),
    );
    renderPage();

    expect(await within(screen.getByRole('group', { name: 'Spent in Oct' })).findByText('$150.00')).toBeInTheDocument();
    expect(await screen.findByText('50% more than Sep 2026')).toBeInTheDocument();
    expect(screen.getByText('Groceries')).toBeInTheDocument();
  });
});
