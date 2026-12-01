import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { handlers, recurringFixture, txFixture } from '../../../mocks/handlers';
import { AccountDetail } from './AccountDetail';

const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage(id: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AccountDetail id={id} />
    </QueryClientProvider>,
  );
}

const visa = { id: 'a3', name: 'Visa', type: 'CREDIT_CARD', openingBalance: 0, balance: -120.5, paymentAccount: false, lastTransactionOn: '2026-10-02' };

describe('AccountDetail', () => {
  it('shows a card with the bill that pays it, its transactions and an import link for it', async () => {
    const asked: string[] = [];
    server.use(
      http.get('*/api/accounts/a3', () => HttpResponse.json(visa)),
      http.get('*/api/recurring-items', () =>
        HttpResponse.json([{ ...recurringFixture[1], id: 'r9', name: 'Visa Card', kind: 'CARD_PAYMENT', cardAccountId: 'a3', cardAccountName: 'Visa' }]),
      ),
      http.get('*/api/transactions', ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json({ content: [{ ...txFixture, accountId: 'a3', description: 'NETFLIX' }], page: 0, size: 50, totalElements: 1, totalPages: 1 });
      }),
    );
    renderPage('a3');

    expect(await screen.findByRole('heading', { name: 'Visa' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Import statement' })).toHaveAttribute('href', '/spending/import?account=a3');
    expect(screen.getByText('Oct 2')).toBeInTheDocument();
    expect(await screen.findByText(/Paid by the/)).toHaveTextContent('Paid by the Visa Card bill from DCU, day 10.');
    expect(await screen.findByText('NETFLIX')).toBeInTheDocument();
    expect(asked[0]).toContain('accountId=a3');
  });
});
