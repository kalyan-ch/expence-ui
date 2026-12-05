import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlers, txFixture } from '../../mocks/handlers';
import { GlobalMonth } from '../../components/MonthSwitcher';
import SpendingPage from './page';
import CategorizePage from './categorize/page';

const server = setupServer(...handlers);
beforeAll(() => server.listen());
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 11) }));
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

function renderPage(page: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <GlobalMonth />
      {page}
    </QueryClientProvider>,
  );
}

const SPEND = [
  { categoryId: 'c1', categoryName: 'Groceries', total: 300 },
  { categoryId: null, categoryName: 'Uncategorized', total: 100 },
];
const MERCHANTS = [{ key: 'trader joe', example: "TRADER JOE'S #123", type: 'EXPENSE', count: 3, total: 120.5 }];

describe('SpendingPage', () => {
  it('shows the month by category, flags what is uncategorized, and lists a category on click', async () => {
    const asked: string[] = [];
    server.use(
      http.get('*/api/reports/by-category', ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json(SPEND);
      }),
      http.get('*/api/category-rules/merchants', () => HttpResponse.json(MERCHANTS)),
      http.get('*/api/transactions', ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json({ content: [{ ...txFixture, categoryId: null, categoryName: null, description: 'QUIXOTIC CAFE' }], page: 0, size: 200, totalElements: 1, totalPages: 1 });
      }),
    );
    const user = userEvent.setup();
    renderPage(<SpendingPage />);

    expect(within(await screen.findByRole('group', { name: /^Spent in/ })).getByText('$400.00')).toBeInTheDocument();
    expect(asked[0]).toContain('from=2026-11-01&to=2026-11-30&kind=EXPENSE');
    expect(screen.getByText(/\$100\.00 of this month isn't categorized yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Categorize by merchant' })).toHaveAttribute('href', '/spending/categorize');
    expect(within(screen.getByRole('table', { name: 'All categories' })).getByText('75.0%')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Uncategorized' }));
    expect(await screen.findByText('QUIXOTIC CAFE')).toBeInTheDocument();
    expect(asked.at(-1)).toContain('uncategorized=true');

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(asked.at(-1)).toContain('from=2026-10-01&to=2026-10-31'));
  });
});

describe('CategorizePage', () => {
  it('files a merchant under a category with the pattern as edited', async () => {
    const saved: unknown[] = [];
    server.use(
      http.get('*/api/category-rules/merchants', () => HttpResponse.json(MERCHANTS)),
      http.get('*/api/category-rules', () => HttpResponse.json([])),
      http.post('*/api/category-rules', async ({ request }) => {
        saved.push(await request.json());
        return HttpResponse.json({ applied: 3, rule: { id: 'r1', pattern: 'trader', categoryId: 'c1', categoryName: 'Groceries', categoryKind: 'EXPENSE' } });
      }),
    );
    const user = userEvent.setup();
    renderPage(<CategorizePage />);

    const match = await screen.findByLabelText("TRADER JOE'S #123 match");
    expect(match).toHaveValue('trader joe');
    const file = screen.getByRole('button', { name: 'File' });
    expect(file).toBeDisabled();
    // Only expense categories fit a purchase.
    const select = screen.getByLabelText("TRADER JOE'S #123 category");
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Pick a category', 'Groceries', 'Pets']));

    await user.clear(match);
    await user.type(match, 'trader');
    await user.selectOptions(select, 'c1');
    await user.click(file);

    expect(await screen.findByRole('status')).toHaveTextContent('Filed 3 transactions under Groceries.');
    expect(saved).toEqual([{ pattern: 'trader', categoryId: 'c1' }]);
  });
});

describe('CategorizePage rules', () => {
  it('runs every rule over what is still uncategorized', async () => {
    server.use(
      http.get('*/api/category-rules/merchants', () => HttpResponse.json(MERCHANTS)),
      http.get('*/api/category-rules', () => HttpResponse.json([])),
      http.post('*/api/category-rules/apply', () => HttpResponse.json({ applied: 7 })),
    );
    const user = userEvent.setup();
    renderPage(<CategorizePage />);

    await user.click(await screen.findByRole('button', { name: 'Run rules on these' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Filed 7 transactions by your rules.');
  });
});

describe('Refunds', () => {
  it('a card refund is filed under an expense category, and a category with more back than spent shows as money back', async () => {
    server.use(
      http.get('*/api/category-rules/merchants', () =>
        HttpResponse.json([{ key: 'zephyrmart return', example: 'ZEPHYRMART RETURN', type: 'INCOME', refund: true, count: 1, total: 40 }]),
      ),
      http.get('*/api/category-rules', () => HttpResponse.json([])),
    );
    renderPage(<CategorizePage />);
    expect(await screen.findByText(/refunded: pick what was bought/)).toBeInTheDocument();
    const select = screen.getByLabelText('ZEPHYRMART RETURN category');
    await waitFor(() => expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Pick a category', 'Groceries', 'Pets']));
  });

  it('shows a net credit as money back with no share of the pie', async () => {
    server.use(
      http.get('*/api/reports/by-category', () =>
        HttpResponse.json([
          { categoryId: 'c1', categoryName: 'Groceries', total: 300 },
          { categoryId: 'c3', categoryName: 'Pets', total: -40 },
        ]),
      ),
      http.get('*/api/category-rules/merchants', () => HttpResponse.json([])),
    );
    renderPage(<SpendingPage />);

    const table = await screen.findByRole('table', { name: 'All categories' });
    const pets = within(table).getByRole('button', { name: 'Pets' }).closest('tr')!;
    expect(within(pets).getByText('$40.00 back')).toBeInTheDocument();
    expect(within(table).getByText('100.0%')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: /^Spent in/ })).getByText('$260.00')).toBeInTheDocument();
  });
});

describe('Shared month', () => {
  it('opens the month in the URL and keeps the change in the URL', async () => {
    const asked: string[] = [];
    server.use(
      http.get('*/api/reports/by-category', ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json(SPEND);
      }),
      http.get('*/api/category-rules/merchants', () => HttpResponse.json([])),
    );
    const { useRouter, useSearchParams } = await import('next/navigation');
    useRouter().push('/spending?month=2026-08');
    const user = userEvent.setup();
    renderPage(<SpendingPage />);

    expect(await screen.findByRole('heading', { name: 'Aug 2026' })).toBeInTheDocument();
    expect(asked[0]).toContain('from=2026-08-01');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'Sep 2026' })).toBeInTheDocument();
    function Probe() {
      return <span data-testid="month">{useSearchParams().get('month')}</span>;
    }
    render(<Probe />);
    expect(screen.getByTestId('month')).toHaveTextContent('2026-09');
  });
});

describe('Transactions tab', () => {
  it('filters by text, account and uncategorized', async () => {
    const asked: string[] = [];
    server.use(
      http.get('*/api/transactions', ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json({ content: [{ ...txFixture, description: 'QUIXOTIC CAFE' }], page: 0, size: 200, totalElements: 1, totalPages: 1 });
      }),
    );
    const { default: TransactionsPage } = await import('./transactions/page');
    const user = userEvent.setup();
    renderPage(<TransactionsPage />);

    expect(await screen.findByText('QUIXOTIC CAFE')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Transactions' })).getByText('1')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Out' })).getByText('$42.00')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'In' })).getByText('$0.00')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search'), 'cafe');
    await user.selectOptions(screen.getByLabelText('Category'), 'none');
    await user.selectOptions(await screen.findByLabelText('Account'), 'a1');
    await waitFor(() => expect(asked.at(-1)).toMatch(/accountId=a1.*uncategorized=true.*q=cafe/));
    expect(asked.at(-1)).toContain('from=2026-11-01&to=2026-11-30');
  });
});
