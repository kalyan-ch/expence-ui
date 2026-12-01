import { SectionTabs } from '../../components/SectionTabs';

export default function BillsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SectionTabs
        label="Bills"
        tabs={[
          { href: '/bills', label: 'This month' },
          { href: '/bills/recurring', label: 'Recurring', match: ['/bills/recurring', '/bills/setup'] },
        ]}
      />
      {children}
    </>
  );
}
