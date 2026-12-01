import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlers } from '../mocks/handlers';
import { ExpenditureTrend } from './ExpenditureTrend';

const server = setupServer(...handlers);

beforeAll(() => server.listen());
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 8, 15) }));
afterEach(() => {
  server.resetHandlers();
  vi.useRealTimers();
});
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ExpenditureTrend thisMonth="2026-10" />
    </QueryClientProvider>,
  );
}

describe('ExpenditureTrend', () => {
  it('labels each plan by its spending month and stops at this month', async () => {
    vi.setSystemTime(new Date(2026, 9, 14));
    renderPage();

    const latest = await screen.findByRole('group', { name: "Sep '26 expenditure" });
    expect(within(latest).getByText('$3,633.28')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Highest month' })).getByText("Aug '26")).toBeInTheDocument();
    // November's plan (opened early in Bills) is not drawn yet.
    expect(screen.queryByText('$777.00')).not.toBeInTheDocument();
  });
});
