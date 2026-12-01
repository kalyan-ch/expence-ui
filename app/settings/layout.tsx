import { SectionTabs } from '../../components/SectionTabs';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SectionTabs
        label="Settings"
        tabs={[
          { href: '/settings/categories', label: 'Categories' },
          { href: '/settings/rules', label: 'Rules' },
          { href: '/settings/notifications', label: 'Notifications' },
        ]}
      />
      {children}
    </>
  );
}
