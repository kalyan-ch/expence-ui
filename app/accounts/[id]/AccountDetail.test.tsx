import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { accountsFixture, handlers, recurringFixture, txFixture } from '../../../mocks/handlers';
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
  it('shows a card with what is owed, the bill that pays it, its transactions and an import link for it', async () => {
    const asked: string[] = [];
    server.use(
      http.get('*/api/accounts/a3', () => HttpResponse.json(visa)),
      http.get('*/api/recurring-items', () =>
        HttpResponse.json([{ ...recurringFixture[1], id: 'r9', name: 'Visa Card', kind: 'CARD_PAYMENT', cardAccountId: 'a3', cardAccountName: 'Visa' }]),
      ),
      http.get('*/api/transactions', ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json({ content: [{ ...txFixture, accountId: 'a3', description: 'NETFLIX' }], page: 0, size: 20, totalElements: 1, totalPages: 1 });
      }),
    );
    renderPage('a3');

    expect(await screen.findByRole('heading', { name: 'Visa' })).toBeInTheDocument();
    expect(screen.getByText('Credit card · updated Oct 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Import statement' })).toHaveAttribute('href', '/spending/import?account=a3');
    expect(within(screen.getByRole('group', { name: 'Owed now' })).getByText('$120.50')).toBeInTheDocument();
    const payments = await screen.findByRole('table', { name: 'Payments' });
    expect(within(payments).getByText('Visa Card')).toBeInTheDocument();
    expect(within(payments).getByText('DCU')).toBeInTheDocument();
    expect(await within(screen.getByRole('group', { name: 'Paid from' })).findByText('DCU')).toBeInTheDocument();
    expect(await screen.findByText('NETFLIX')).toBeInTheDocument();
    expect(asked[0]).toContain('accountId=a3');
  });

  it("a checking account lists the bills paid from it, and a new one is added to it", async () => {
    let posted: unknown;
    server.use(
      http.get('*/api/accounts/a1', () => HttpResponse.json({ ...accountsFixture[0], lastTransactionOn: null })),
      http.post('*/api/recurring-items', async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderPage('a1');

    const bills = await screen.findByRole('table', { name: 'Bills paid from here' });
    expect(within(bills).getByText('Rent')).toBeInTheDocument();
    expect(within(bills).queryByText('Car')).not.toBeInTheDocument();
    expect(screen.getByText('No pay lands here.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add bill or pay/ }));
    await user.type(screen.getByLabelText('Name'), 'Gym');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(posted).toMatchObject({ name: 'Gym', kind: 'EXPENSE', accountId: 'a1', active: true }));
  });
});
