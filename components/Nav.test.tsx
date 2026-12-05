import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
// The test router from vitest.setup.ts; renamed because it is called outside a component here.
import { useRouter as testRouter } from 'next/navigation';
import { Nav } from './Nav';

function at(url: string) {
  testRouter().push(url);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Nav />
    </QueryClientProvider>,
  );
}

const current = () => screen.queryAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page').map((l) => l.getAttribute('aria-label') ?? l.textContent);

describe('Nav', () => {
  it('lists the four sections and settings, and marks Home on the home page', () => {
    at('/');
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Home', 'Bills', 'Spending', 'Accounts']);
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings/categories');
    expect(current()).toEqual(['Home']);
  });

  it.each([
    ['/bills', 'Bills'],
    ['/bills/setup', 'Bills'],
    ['/spending/categorize', 'Spending'],
    ['/accounts', 'Accounts'],
    ['/settings/rules', 'Settings'],
  ])('on %s the %s section is marked', (path, label) => {
    at(path);
    expect(current()).toEqual([label]);
  });

  it('keeps the month when moving between sections', () => {
    at('/bills?month=2026-10');
    expect(screen.getByRole('link', { name: 'Spending' })).toHaveAttribute('href', '/spending?month=2026-10');
  });
});
