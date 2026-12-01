import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CategoryDonut } from './CategoryDonut';

const row = (categoryName: string, total: number) => ({ categoryId: categoryName, categoryName, total });

describe('CategoryDonut', () => {
  it('folds the tail into a slice named by count, so it never clashes with a real "Other" category', () => {
    render(
      <CategoryDonut
        title="Spending"
        data={[row('Other', 932), row('Health', 630.86), row('Dining', 494.11), row('Travel', 348.25), row('Groceries', 339.55), row('Shopping', 300), row('Transport', 200.35), row('Fees', 80)]}
      />,
    );

    const legend = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(legend).toHaveLength(6);
    expect(legend.filter((t) => t?.startsWith('Other'))).toHaveLength(1);
    expect(legend[5]).toContain('3 more categories$580.35');
  });
});
