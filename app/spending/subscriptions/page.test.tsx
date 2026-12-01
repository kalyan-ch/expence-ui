import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlers } from '../../../mocks/handlers';
import SubscriptionsPage from './page';

const server = setupServer(...handlers);
beforeAll(() => server.listen());
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 12) }));
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SubscriptionsPage />
    </QueryClientProvider>,
  );
}

const base = { accountId: 'a3', accountName: 'Visa', categoryId: null, categoryName: null, matchPattern: 'netflix', notes: null, cancelledOn: null, charges: 3 };
const SUBS = [
  { ...base, id: 's1', name: 'Netflix', amount: 15.49, cycle: 'MONTHLY', monthlyCost: 15.49, nextRenewal: '2026-11-20', active: true, lastChargedOn: '2026-10-20', lastChargedAmount: 17.99 },
  { ...base, id: 's2', name: 'iCloud', amount: 120, cycle: 'YEARLY', monthlyCost: 10, nextRenewal: '2027-03-01', active: true, matchPattern: 'apple', lastChargedOn: null, lastChargedAmount: null },
  { ...base, id: 's3', name: 'Hulu', amount: 7.99, cycle: 'MONTHLY', monthlyCost: 7.99, nextRenewal: null, active: false, cancelledOn: '2026-09-01', lastChargedOn: '2026-10-01', lastChargedAmount: 7.99 },
];
const SUGGESTIONS = [
  { key: 'spotify usa', example: 'SPOTIFY USA', amount: 11.99, cycle: 'MONTHLY', monthlyCost: 11.99, lastChargedOn: '2026-11-03', charges: 5, accountId: 'a3', accountName: 'Visa' },
];

describe('SubscriptionsPage', () => {
  it('totals active subscriptions, lists renewals due soon, and flags price changes and charges after cancelling', async () => {
    server.use(
      http.get('*/api/subscriptions', () => HttpResponse.json(SUBS)),
      http.get('*/api/subscriptions/suggestions', () => HttpResponse.json([])),
    );
    renderPage();

    expect(within(await screen.findByRole('group', { name: 'Per month' })).getByText('$25.49')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Per year' })).getByText('$305.88')).toBeInTheDocument();
    expect(screen.getByText(/Nov 20 · Netflix/)).toBeInTheDocument();
    expect(screen.queryByText(/Mar 1 · iCloud/)).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Subscriptions' });
    expect(within(table).getByText('Price up from $15.49')).toBeInTheDocument();
    expect(within(table).getByText('none found')).toBeInTheDocument();
    expect(screen.getByText('Still charged on Oct 1')).toBeInTheDocument();
  });

  it('tracks a suggested merchant with the suggestion filled in, or dismisses it', async () => {
    const created: unknown[] = [];
    const dismissed: unknown[] = [];
    server.use(
      http.get('*/api/subscriptions', () => HttpResponse.json([])),
      http.get('*/api/subscriptions/suggestions', () => HttpResponse.json(SUGGESTIONS)),
      http.post('*/api/subscriptions', async ({ request }) => {
        created.push(await request.json());
        return HttpResponse.json(SUBS[0], { status: 201 });
      }),
      http.post('*/api/subscriptions/suggestions/dismiss', async ({ request }) => {
        dismissed.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    const list = await screen.findByRole('list', { name: 'Suggested subscriptions' });
    expect(within(list).getByText(/\$11\.99 monthly · 5 charges, latest Nov 3 · Visa/)).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: 'Track' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Spotify Usa');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(created[0]).toMatchObject({ name: 'Spotify Usa', amount: 11.99, cycle: 'MONTHLY', accountId: 'a3', matchPattern: 'spotify usa', active: true }),
    );

    await user.click(within(list).getByRole('button', { name: 'Not a subscription' }));
    await waitFor(() => expect(dismissed).toEqual([{ key: 'spotify usa' }]));
  });

  it('marking one cancelled sends it inactive', async () => {
    const puts: unknown[] = [];
    server.use(
      http.get('*/api/subscriptions', () => HttpResponse.json(SUBS)),
      http.get('*/api/subscriptions/suggestions', () => HttpResponse.json([])),
      http.put('*/api/subscriptions/:id', async ({ request }) => {
        puts.push(await request.json());
        return HttpResponse.json(SUBS[0]);
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Cancel Netflix' }));
    await waitFor(() => expect(puts[0]).toMatchObject({ name: 'Netflix', active: false }));
  });
});

describe('Add subscription from a transaction', () => {
  it('searches purchases and fills the form from the one picked', async () => {
    const asked: string[] = [];
    const created: unknown[] = [];
    server.use(
      http.get('*/api/subscriptions', () => HttpResponse.json([])),
      http.get('*/api/subscriptions/suggestions', () => HttpResponse.json([])),
      http.get('*/api/transactions', ({ request }) => {
        const url = new URL(request.url);
        asked.push(url.search);
        const netflix = {
          id: 't9', accountId: 'a3', accountName: 'Visa', categoryId: 'c3', categoryName: 'Pets', amount: -17.99, type: 'EXPENSE',
          occurredOn: '2026-10-20', description: 'NETFLIX.COM 866-579', transferGroupId: null,
        };
        return HttpResponse.json({ content: url.searchParams.get('q') ? [netflix] : [], page: 0, size: 8, totalElements: 1, totalPages: 1 });
      }),
      http.post('*/api/subscriptions', async ({ request }) => {
        created.push(await request.json());
        return HttpResponse.json(SUBS[0], { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Add subscription' }));
    await user.type(screen.getByLabelText(/Pick from a transaction/), 'netflix');
    const results = await screen.findByRole('list', { name: 'Matching purchases' });
    expect(asked.at(-1)).toMatch(/type=EXPENSE.*q=netflix/);
    // A year back, so yearly renewals can be found.
    expect(asked.at(-1)).toContain('from=2025-10-08');

    await user.click(within(results).getByRole('button', { name: /NETFLIX\.COM 866-579/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Filled in from NETFLIX.COM 866-579 on Oct 20.');
    expect(screen.getByLabelText('Name')).toHaveValue('Netflix Com');
    expect(screen.getByLabelText('Price')).toHaveValue(17.99);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(created[0]).toMatchObject({ name: 'Netflix Com', amount: 17.99, accountId: 'a3', categoryId: 'c3', matchPattern: 'netflix com' }),
    );
  });
});
