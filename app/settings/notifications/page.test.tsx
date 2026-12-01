import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { describeCron } from '../../../lib/format';
import NotificationsPage from './page';

const server = setupServer();
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NotificationsPage />
    </QueryClientProvider>,
  );
}

describe('NotificationsPage', () => {
  it('says when the digest goes out and sends a test message', async () => {
    let sent = 0;
    server.use(
      http.get('*/api/notifications/status', () => HttpResponse.json({ enabled: true, cron: '0 0 8 * * *', zone: 'America/New_York', leadDays: 3 })),
      http.post('*/api/notifications/test', () => {
        sent++;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Discord is connected.')).toBeInTheDocument();
    expect(screen.getByText(/next 3 days goes out every day at 08:00 \(America\/New_York\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send a test message' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Sent.');
    expect(sent).toBe(1);
  });

  it('explains the setup and disables sending when no webhook is set', async () => {
    server.use(http.get('*/api/notifications/status', () => HttpResponse.json({ enabled: false, cron: '0 0 8 * * *', zone: 'UTC', leadDays: 3 })));
    renderPage();

    expect(await screen.findByText('Discord is not set up.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send a test message' })).toBeDisabled();
  });

  it.each([
    ['0 0 8 * * *', 'every day at 08:00'],
    ['0 30 7 * * *', 'every day at 07:30'],
    ['0 0 8 * * MON', 'on the schedule "0 0 8 * * MON"'],
  ])('describeCron(%s)', (cron, text) => expect(describeCron(cron)).toBe(text));
});
