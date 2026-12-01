'use client';

import { SectionTabs } from '../../components/SectionTabs';
import { useMerchants } from '../../lib/hooks/useCategoryRules';

export default function SpendingLayout({ children }: { children: React.ReactNode }) {
  const merchants = useMerchants();
  return (
    <>
      <SectionTabs
        label="Spending"
        tabs={[
          { href: '/spending', label: 'Overview' },
          { href: '/spending/transactions', label: 'Transactions' },
          { href: '/spending/subscriptions', label: 'Subscriptions' },
          { href: '/spending/categorize', label: 'Categorize', count: merchants.data?.length },
          { href: '/spending/import', label: 'Import' },
        ]}
      />
      {children}
    </>
  );
}
